import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { generateKeyBetween } from 'fractional-indexing';
import { db, enqueueOutbox } from '../../lib/db';
import { compareTabsByPosition } from './useTabs';
import type { EntryRecord, TabRecord } from '../../types/database';

describe('Dexie tabs & entries behavior', () => {
  beforeEach(async () => {
    await db.tabs.clear();
    await db.entries.clear();
    await db.outbox.clear();
  });

  it('orders tabs lexicographically using fractional-indexing positions', () => {
    const p1 = generateKeyBetween(null, null); // a0
    const p2 = generateKeyBetween(p1, null); // a1
    const pMid = generateKeyBetween(p1, p2); // a0V

    const makeTab = (id: string, position: string): TabRecord => ({
      id,
      user_id: 'u1',
      name: id,
      color: '#4f46e5',
      position,
      archived: false,
      created_at: '2026-12-02T00:00:00.000Z',
      updated_at: '2026-12-02T00:00:00.000Z',
      deleted_at: null,
    });

    const sorted = [makeTab('t2', p2), makeTab('tMid', pMid), makeTab('t1', p1)].sort(
      compareTabsByPosition,
    );
    expect(sorted.map((t) => t.id)).toEqual(['t1', 'tMid', 't2']);
  });

  it('coalesces outbox mutations per (table, row_id)', async () => {
    const entry: EntryRecord = {
      id: 'e1',
      user_id: 'u1',
      tab_id: 't1',
      content: 'v1',
      pinned: false,
      created_at: '2026-12-02T01:00:00.000Z',
      updated_at: '2026-12-02T01:00:00.000Z',
      edited_at: null,
      deleted_at: null,
    };

    await db.transaction('rw', db.entries, db.outbox, async () => {
      await db.entries.put(entry);
      await enqueueOutbox(db, {
        table: 'entries',
        row_id: entry.id,
        op: 'upsert',
        payload: entry,
        updated_at: entry.updated_at,
        created_at: entry.created_at,
      });

      const updated = {
        ...entry,
        content: 'v2',
        edited_at: '2026-12-02T01:00:05.000Z',
        updated_at: '2026-12-02T01:00:05.000Z',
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

    const queue = await db.outbox.toArray();
    expect(queue).toHaveLength(1);
    expect((queue[0]?.payload as EntryRecord).content).toBe('v2');
  });
});
