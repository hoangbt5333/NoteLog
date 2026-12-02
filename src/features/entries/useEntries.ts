import { useLiveQuery } from 'dexie-react-hooks';
import { db, enqueueOutbox } from '../../lib/db';
import { generateUuid, nextUpdatedAt } from '../../lib/utils';
import type { EntryRecord } from '../../types/database';

export function useEntries(userId: string | undefined, tabId: string | null) {
  const entries = useLiveQuery(
    async () => {
      if (!userId || !tabId) return [] as EntryRecord[];
      const rows = await db.entries
        .where('[tab_id+created_at]')
        .between([tabId, ''], [tabId, '\uffff'])
        .filter((e) => e.user_id === userId && e.deleted_at === null)
        .toArray();
      return rows.sort((a, b) =>
        a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id.localeCompare(b.id),
      );
    },
    [userId, tabId],
    [] as EntryRecord[],
  );

  const createEntry = async (content: string): Promise<EntryRecord | null> => {
    if (!userId || !tabId) return null;
    const trimmed = content.trim();
    if (!trimmed) return null;

    const nowIso = new Date().toISOString();
    const newEntry: EntryRecord = {
      id: generateUuid(),
      user_id: userId,
      tab_id: tabId,
      content: trimmed,
      pinned: false,
      created_at: nowIso,
      updated_at: nowIso,
      edited_at: null,
      deleted_at: null,
    };

    await db.transaction('rw', db.entries, db.outbox, async () => {
      await db.entries.put(newEntry);
      await enqueueOutbox(db, {
        table: 'entries',
        row_id: newEntry.id,
        op: 'upsert',
        payload: newEntry,
        updated_at: newEntry.updated_at,
        created_at: nowIso,
      });
    });

    return newEntry;
  };

  const updateEntry = async (entryId: string, content: string): Promise<void> => {
    const trimmed = content.trim();
    if (!trimmed) return;

    await db.transaction('rw', db.entries, db.outbox, async () => {
      const existing = await db.entries.get(entryId);
      if (!existing || existing.deleted_at !== null) return;
      if (existing.content === trimmed) return;

      const nowIso = nextUpdatedAt(existing.updated_at);
      const updated: EntryRecord = {
        ...existing,
        content: trimmed,
        edited_at: nowIso,
        updated_at: nowIso,
      };

      await db.entries.put(updated);
      await enqueueOutbox(db, {
        table: 'entries',
        row_id: updated.id,
        op: 'upsert',
        payload: updated,
        updated_at: updated.updated_at,
        created_at: updated.updated_at,
      });
    });
  };

  const togglePinEntry = async (entryId: string): Promise<void> => {
    await db.transaction('rw', db.entries, db.outbox, async () => {
      const existing = await db.entries.get(entryId);
      if (!existing || existing.deleted_at !== null) return;

      const updated: EntryRecord = {
        ...existing,
        pinned: !existing.pinned,
        updated_at: nextUpdatedAt(existing.updated_at),
      };

      await db.entries.put(updated);
      await enqueueOutbox(db, {
        table: 'entries',
        row_id: updated.id,
        op: 'upsert',
        payload: updated,
        updated_at: updated.updated_at,
        created_at: updated.updated_at,
      });
    });
  };

  const deleteEntry = async (entryId: string): Promise<void> => {
    await db.transaction('rw', db.entries, db.outbox, async () => {
      const existing = await db.entries.get(entryId);
      if (!existing || existing.deleted_at !== null) return;

      const deletedAt = new Date().toISOString();
      const updated: EntryRecord = {
        ...existing,
        deleted_at: deletedAt,
        updated_at: nextUpdatedAt(existing.updated_at),
      };

      await db.entries.put(updated);
      await enqueueOutbox(db, {
        table: 'entries',
        row_id: updated.id,
        op: 'delete',
        payload: updated,
        updated_at: updated.updated_at,
        created_at: updated.updated_at,
      });
    });
  };

  return {
    entries,
    createEntry,
    updateEntry,
    togglePinEntry,
    deleteEntry,
  };
}
