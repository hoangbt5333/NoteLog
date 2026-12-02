import { useLiveQuery } from 'dexie-react-hooks';
import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';
import { db, enqueueOutbox } from '../../lib/db';
import { DEFAULT_TAB_COLOR } from '../../lib/colors';
import { generateUuid, nextUpdatedAt } from '../../lib/utils';
import type { TabRecord } from '../../types/database';

export function compareTabsByPosition(a: TabRecord, b: TabRecord): number {
  if (a.position < b.position) return -1;
  if (a.position > b.position) return 1;
  if (a.created_at < b.created_at) return -1;
  if (a.created_at > b.created_at) return 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function useTabs(userId: string | undefined) {
  const allTabs = useLiveQuery(
    async () => {
      if (!userId) return [] as TabRecord[];
      const rows = await db.tabs
        .where('user_id')
        .equals(userId)
        .filter((t) => t.deleted_at === null)
        .toArray();
      return rows.sort(compareTabsByPosition);
    },
    [userId],
    [] as TabRecord[],
  );

  const activeTabs = allTabs.filter((t) => !t.archived);
  const archivedTabs = allTabs.filter((t) => t.archived);

  const createTab = async (name: string, color: string | null = DEFAULT_TAB_COLOR) => {
    if (!userId) return null;
    const trimmed = name.trim();
    if (!trimmed) return null;

    const nowIso = new Date().toISOString();
    const lastTab = allTabs[allTabs.length - 1];
    const position = generateKeyBetween(lastTab ? lastTab.position : null, null);

    const newTab: TabRecord = {
      id: generateUuid(),
      user_id: userId,
      name: trimmed,
      color,
      position,
      archived: false,
      created_at: nowIso,
      updated_at: nowIso,
      deleted_at: null,
    };

    await db.transaction('rw', db.tabs, db.outbox, async () => {
      await db.tabs.put(newTab);
      await enqueueOutbox(db, {
        table: 'tabs',
        row_id: newTab.id,
        op: 'upsert',
        payload: newTab,
        updated_at: newTab.updated_at,
        created_at: nowIso,
      });
    });

    return newTab;
  };

  const updateTab = async (
    tabId: string,
    updates: Partial<Pick<TabRecord, 'name' | 'color' | 'archived'>>,
  ) => {
    await db.transaction('rw', db.tabs, db.outbox, async () => {
      const existing = await db.tabs.get(tabId);
      if (!existing || existing.deleted_at !== null) return;

      const updated: TabRecord = {
        ...existing,
        ...updates,
        name: updates.name !== undefined ? updates.name.trim() || existing.name : existing.name,
        updated_at: nextUpdatedAt(existing.updated_at),
      };

      await db.tabs.put(updated);
      await enqueueOutbox(db, {
        table: 'tabs',
        row_id: updated.id,
        op: 'upsert',
        payload: updated,
        updated_at: updated.updated_at,
        created_at: updated.updated_at,
      });
    });
  };

  const reorderTab = async (orderedTabIds: string[], movedTabId: string) => {
    const newIndex = orderedTabIds.indexOf(movedTabId);
    if (newIndex === -1) return;

    await db.transaction('rw', db.tabs, db.outbox, async () => {
      const rows = await db.tabs.bulkGet(orderedTabIds);
      const validRows = rows.filter(
        (r): r is TabRecord => Boolean(r && r.deleted_at === null),
      );
      const byId = new Map(validRows.map((r) => [r.id, r]));
      const moved = byId.get(movedTabId);
      if (!moved) return;

      const prevId = newIndex > 0 ? orderedTabIds[newIndex - 1] : undefined;
      const nextId =
        newIndex < orderedTabIds.length - 1 ? orderedTabIds[newIndex + 1] : undefined;
      const prevPos = prevId ? (byId.get(prevId)?.position ?? null) : null;
      const nextPos = nextId ? (byId.get(nextId)?.position ?? null) : null;

      // Normal single-row update using fractional indexing
      if (prevPos === null || nextPos === null || prevPos < nextPos) {
        const nextPosition = generateKeyBetween(prevPos, nextPos);
        const updated: TabRecord = {
          ...moved,
          position: nextPosition,
          updated_at: nextUpdatedAt(moved.updated_at),
        };
        await db.tabs.put(updated);
        await enqueueOutbox(db, {
          table: 'tabs',
          row_id: updated.id,
          op: 'upsert',
          payload: updated,
          updated_at: updated.updated_at,
          created_at: updated.updated_at,
        });
        return;
      }

      // Rare tie fallback: normalize positions if concurrent offline inserts collided
      const keys = generateNKeysBetween(null, null, orderedTabIds.length);
      for (let i = 0; i < orderedTabIds.length; i++) {
        const id = orderedTabIds[i];
        const row = id ? byId.get(id) : undefined;
        const key = keys[i];
        if (!row || !key || row.position === key) continue;
        const updated: TabRecord = {
          ...row,
          position: key,
          updated_at: nextUpdatedAt(row.updated_at),
        };
        await db.tabs.put(updated);
        await enqueueOutbox(db, {
          table: 'tabs',
          row_id: updated.id,
          op: 'upsert',
          payload: updated,
          updated_at: updated.updated_at,
          created_at: updated.updated_at,
        });
      }
    });
  };

  /**
   * Soft-deletes the tab and all its non-deleted entries locally + queues tombstones.
   */
  const deleteTab = async (tabId: string) => {
    await db.transaction('rw', db.tabs, db.entries, db.outbox, async () => {
      const existing = await db.tabs.get(tabId);
      if (!existing || existing.deleted_at !== null) return;

      const deletedAt = new Date().toISOString();
      const tabUpdatedAt = nextUpdatedAt(existing.updated_at);
      const deletedTab: TabRecord = {
        ...existing,
        deleted_at: deletedAt,
        updated_at: tabUpdatedAt,
      };

      await db.tabs.put(deletedTab);
      await enqueueOutbox(db, {
        table: 'tabs',
        row_id: deletedTab.id,
        op: 'delete',
        payload: deletedTab,
        updated_at: tabUpdatedAt,
        created_at: tabUpdatedAt,
      });

      const tabEntries = await db.entries
        .where('tab_id')
        .equals(tabId)
        .filter((e) => e.deleted_at === null)
        .toArray();

      for (const entry of tabEntries) {
        const entryUpdatedAt = nextUpdatedAt(entry.updated_at);
        const deletedEntry = {
          ...entry,
          deleted_at: deletedAt,
          updated_at: entryUpdatedAt,
        };
        await db.entries.put(deletedEntry);
        await enqueueOutbox(db, {
          table: 'entries',
          row_id: deletedEntry.id,
          op: 'delete',
          payload: deletedEntry,
          updated_at: entryUpdatedAt,
          created_at: entryUpdatedAt,
        });
      }
    });
  };

  return {
    allTabs,
    activeTabs,
    archivedTabs,
    createTab,
    updateTab,
    reorderTab,
    deleteTab,
  };
}
