import type { SupabaseClient } from '@supabase/supabase-js';
import type { NoteLogDB } from '../../lib/db';
import type { EntryRecord, OutboxItem, TabRecord } from '../../types/database';

const EPOCH_ISO = '1970-01-01T00:00:00.000Z';
const PULL_BATCH_SIZE = 500;

export function compareIsoTimestamps(a: string, b: string): number {
  const msA = Date.parse(a);
  const msB = Date.parse(b);
  if (!Number.isNaN(msA) && !Number.isNaN(msB) && msA !== msB) {
    return msA > msB ? 1 : -1;
  }
  return a > b ? 1 : a < b ? -1 : 0;
}

function sanitizeTabPayload(row: TabRecord): TabRecord {
  return {
    id: row.id,
    user_id: row.user_id,
    name: row.name,
    color: row.color ?? null,
    position: row.position,
    archived: Boolean(row.archived),
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at ?? null,
  };
}

function sanitizeEntryPayload(row: EntryRecord): EntryRecord {
  return {
    id: row.id,
    user_id: row.user_id,
    tab_id: row.tab_id,
    content: row.content,
    pinned: Boolean(row.pinned),
    created_at: row.created_at,
    updated_at: row.updated_at,
    edited_at: row.edited_at ?? null,
    deleted_at: row.deleted_at ?? null,
  };
}

export interface FlushResult {
  flushed: number;
  failed: number;
  lastError: string | null;
}

/**
 * Flushes pending mutations from Dexie `outbox` to Supabase.
 * Tabs are always pushed before entries to satisfy foreign key constraints.
 */
export async function flushOutbox(
  targetDb: NoteLogDB,
  client: SupabaseClient,
  userId: string,
): Promise<FlushResult> {
  const items = await targetDb.outbox.orderBy('id').toArray();
  const userItems = items.filter((item) => item.payload.user_id === userId);
  if (userItems.length === 0) {
    return { flushed: 0, failed: 0, lastError: null };
  }

  const tabItems = userItems.filter((i) => i.table === 'tabs');
  const entryItems = userItems.filter((i) => i.table === 'entries');
  const ordered: OutboxItem[] = [...tabItems, ...entryItems];

  let flushed = 0;
  let failed = 0;
  let lastError: string | null = null;

  for (const item of ordered) {
    const { error } =
      item.table === 'tabs'
        ? await client
            .from('tabs')
            .upsert(sanitizeTabPayload(item.payload as TabRecord), { onConflict: 'id' })
        : await client
            .from('entries')
            .upsert(sanitizeEntryPayload(item.payload as EntryRecord), { onConflict: 'id' });

    if (error) {
      failed += 1;
      lastError = error.message;
      if (item.id !== undefined) {
        await targetDb.outbox.update(item.id, {
          attempts: item.attempts + 1,
          last_error: error.message,
        });
      }
      // If a tab failed, stop before entries that may depend on it
      if (item.table === 'tabs') break;
      continue;
    }

    flushed += 1;
    if (item.id !== undefined) {
      await targetDb.outbox.delete(item.id);
    }
  }

  return { flushed, failed, lastError };
}

/**
 * Applies incoming server rows to Dexie using Last-Write-Wins by `updated_at`,
 * while respecting newer un-flushed local mutations in the outbox.
 */
export async function applyIncomingTabs(
  targetDb: NoteLogDB,
  rows: TabRecord[],
): Promise<number> {
  if (rows.length === 0) return 0;
  let applied = 0;

  await targetDb.transaction('rw', targetDb.tabs, targetDb.outbox, async () => {
    for (const raw of rows) {
      const incoming = sanitizeTabPayload(raw);
      const pending = await targetDb.outbox
        .where('[table+row_id]')
        .equals(['tabs', incoming.id])
        .first();

      if (pending && compareIsoTimestamps(pending.updated_at, incoming.updated_at) >= 0) {
        continue;
      }

      const local = await targetDb.tabs.get(incoming.id);
      if (!local || compareIsoTimestamps(incoming.updated_at, local.updated_at) > 0) {
        await targetDb.tabs.put(incoming);
        applied += 1;
      }
    }
  });

  return applied;
}

export async function applyIncomingEntries(
  targetDb: NoteLogDB,
  rows: EntryRecord[],
): Promise<number> {
  if (rows.length === 0) return 0;
  let applied = 0;

  await targetDb.transaction('rw', targetDb.entries, targetDb.outbox, async () => {
    for (const raw of rows) {
      const incoming = sanitizeEntryPayload(raw);
      const pending = await targetDb.outbox
        .where('[table+row_id]')
        .equals(['entries', incoming.id])
        .first();

      if (pending && compareIsoTimestamps(pending.updated_at, incoming.updated_at) >= 0) {
        continue;
      }

      const local = await targetDb.entries.get(incoming.id);
      if (!local || compareIsoTimestamps(incoming.updated_at, local.updated_at) > 0) {
        await targetDb.entries.put(incoming);
        applied += 1;
      }
    }
  });

  return applied;
}

async function pullTableDeltas<T extends TabRecord | EntryRecord>(
  targetDb: NoteLogDB,
  client: SupabaseClient,
  table: 'tabs' | 'entries',
  userId: string,
  applyFn: (db: NoteLogDB, rows: T[]) => Promise<number>,
): Promise<void> {
  const cursorKey = `cursor:${table}:${userId}`;
  const cursorRow = await targetDb.syncMeta.get(cursorKey);
  let cursor = cursorRow?.value ?? EPOCH_ISO;

  // Paginate until caught up
  while (true) {
    const columns =
      table === 'tabs'
        ? 'id, user_id, name, color, position, archived, created_at, updated_at, deleted_at'
        : 'id, user_id, tab_id, content, pinned, created_at, updated_at, edited_at, deleted_at';

    const { data, error } = await client
      .from(table)
      .select(columns)
      .eq('user_id', userId)
      .gt('updated_at', cursor)
      .order('updated_at', { ascending: true })
      .limit(PULL_BATCH_SIZE);

    if (error) {
      throw new Error(error.message);
    }

    const rows = (data ?? []) as unknown as T[];
    if (rows.length === 0) break;

    await applyFn(targetDb, rows);

    const lastRow = rows[rows.length - 1]!;
    cursor = lastRow.updated_at;
    await targetDb.syncMeta.put({ key: cursorKey, value: cursor });

    if (rows.length < PULL_BATCH_SIZE) break;
  }
}

export async function runFullSync(
  targetDb: NoteLogDB,
  client: SupabaseClient,
  userId: string,
): Promise<FlushResult> {
  const flushResult = await flushOutbox(targetDb, client, userId);
  await pullTableDeltas<TabRecord>(targetDb, client, 'tabs', userId, applyIncomingTabs);
  await pullTableDeltas<EntryRecord>(targetDb, client, 'entries', userId, applyIncomingEntries);
  return flushResult;
}
