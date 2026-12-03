import { useCallback, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { db } from '../../lib/db';
import { supabase } from '../../lib/supabase';
import type { EntryRecord, TabRecord } from '../../types/database';
import { applyIncomingEntries, applyIncomingTabs, runFullSync } from './syncEngine';

export type SyncState = 'idle' | 'syncing' | 'error';

export function useSync(userId: string | undefined) {
  const online = useOnlineStatus();
  const [status, setStatus] = useState<SyncState>('idle');
  const [lastError, setLastError] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const rerunRequestedRef = useRef(false);

  const pendingCount = useLiveQuery(
    async () => {
      if (!userId) return 0;
      const items = await db.outbox.toArray();
      return items.filter((i) => i.payload.user_id === userId).length;
    },
    [userId],
    0,
  );

  const triggerSync = useCallback(async () => {
    if (!userId || !supabase || !navigator.onLine) return;

    if (inFlightRef.current) {
      rerunRequestedRef.current = true;
      return;
    }

    inFlightRef.current = true;
    setStatus('syncing');
    setLastError(null);

    try {
      const result = await runFullSync(db, supabase, userId);
      if (result.failed > 0) {
        setStatus('error');
        setLastError(result.lastError ?? 'Không thể đồng bộ một số thay đổi.');
      } else {
        setStatus('idle');
      }
    } catch (err) {
      setStatus('error');
      setLastError(err instanceof Error ? err.message : 'Lỗi đồng bộ dữ liệu.');
    } finally {
      inFlightRef.current = false;
      if (rerunRequestedRef.current) {
        rerunRequestedRef.current = false;
        void triggerSync();
      }
    }
  }, [userId]);

  // Initial sync & sync when coming back online
  useEffect(() => {
    if (online && userId) {
      void triggerSync();
    }
  }, [online, userId, triggerSync]);

  // Flush outbox shortly after local writes when online
  useEffect(() => {
    if (!online || !userId || pendingCount === 0) return;
    const timer = window.setTimeout(() => {
      void triggerSync();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [online, userId, pendingCount, triggerSync]);

  // Sync when app returns to foreground (helpful for mobile PWA)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine && userId) {
        void triggerSync();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [userId, triggerSync]);

  // Supabase Realtime subscription for tabs & entries
  useEffect(() => {
    if (!userId || !supabase) return;
    const client = supabase;

    const channel = client
      .channel(`notelog-sync-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tabs',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            void applyIncomingTabs(db, [payload.new as TabRecord]);
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as Partial<TabRecord> | null;
            if (oldRow?.id) {
              void db.tabs.get(oldRow.id).then((local) => {
                if (local && local.deleted_at === null) {
                  const nowIso = new Date().toISOString();
                  void db.tabs.put({ ...local, deleted_at: nowIso, updated_at: nowIso });
                }
              });
            }
          }
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'entries',
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            void applyIncomingEntries(db, [payload.new as EntryRecord]);
          } else if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as Partial<EntryRecord> | null;
            if (oldRow?.id) {
              void db.entries.get(oldRow.id).then((local) => {
                if (local && local.deleted_at === null) {
                  const nowIso = new Date().toISOString();
                  void db.entries.put({ ...local, deleted_at: nowIso, updated_at: nowIso });
                }
              });
            }
          }
        },
      )
      .subscribe((subStatus) => {
        if (subStatus === 'SUBSCRIBED') {
          void triggerSync();
        }
      });

    return () => {
      void client.removeChannel(channel);
    };
  }, [userId, triggerSync]);

  return {
    online,
    status,
    pendingCount,
    lastError,
    syncNow: triggerSync,
  };
}
