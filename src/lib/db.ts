import Dexie, { type Table } from 'dexie';
import type { EntryRecord, OutboxItem, TabRecord } from '../types/database';

export interface SyncMetaRecord {
  key: string;
  value: string;
}

export class NoteLogDB extends Dexie {
  tabs!: Table<TabRecord, string>;
  entries!: Table<EntryRecord, string>;
  outbox!: Table<OutboxItem, number>;
  syncMeta!: Table<SyncMetaRecord, string>;

  constructor(name = 'notelog_db') {
    super(name);
    this.version(1).stores({
      tabs: 'id, user_id, position, updated_at, deleted_at',
      entries: 'id, user_id, tab_id, created_at, updated_at, deleted_at, [tab_id+created_at]',
      outbox: '++id, table, row_id, [table+row_id], created_at',
      syncMeta: 'key',
    });
  }
}

export const db = new NoteLogDB();

/**
 * Enqueue a mutation into the Dexie outbox, coalescing any existing pending
 * item for the same (table, row_id) so only the latest state is flushed.
 * Must be called inside a Dexie transaction that includes `db.outbox`.
 */
export async function enqueueOutbox(
  targetDb: NoteLogDB,
  item: Omit<OutboxItem, 'id' | 'attempts'>,
): Promise<void> {
  const existing = await targetDb.outbox
    .where('[table+row_id]')
    .equals([item.table, item.row_id])
    .toArray();

  if (existing.length > 0) {
    const idsToRemove = existing.map((x) => x.id).filter((id): id is number => id !== undefined);
    if (idsToRemove.length > 0) {
      await targetDb.outbox.bulkDelete(idsToRemove);
    }
  }

  await targetDb.outbox.add({
    ...item,
    attempts: 0,
  });
}
