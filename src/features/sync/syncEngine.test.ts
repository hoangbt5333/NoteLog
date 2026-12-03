import 'fake-indexeddb/auto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, enqueueOutbox } from '../../lib/db';
import type { EntryRecord, TabRecord } from '../../types/database';
import { applyIncomingEntries, flushOutbox } from './syncEngine';

const makeTab = (id: string, updatedAt = '2026-12-03T01:00:00.000Z'): TabRecord => ({
  id,
  user_id: 'u1',
  name: `Tab ${id}`,
  color: '#4f46e5',
  position: 'a0',
  archived: false,
  created_at: '2026-12-03T01:00:00.000Z',
  updated_at: updatedAt,
  deleted_at: null,
});

const makeEntry = (
  id: string,
  tabId: string,
  content: string,
  updatedAt = '2026-12-03T01:00:00.000Z',
): EntryRecord => ({
  id,
  user_id: 'u1',
  tab_id: tabId,
  content,
  pinned: false,
  created_at: '2026-12-03T01:00:00.000Z',
  updated_at: updatedAt,
  edited_at: null,
  deleted_at: null,
});

describe('syncEngine outbox flush & LWW', () => {
  beforeEach(async () => {
    await db.tabs.clear();
    await db.entries.clear();
    await db.outbox.clear();
    await db.syncMeta.clear();
  });

  it('flushes tabs before entries and clears outbox on success', async () => {
    const calls: string[] = [];
    const mockClient = {
      from: (table: string) => ({
        upsert: vi.fn(async (payload: { id: string }) => {
          calls.push(`${table}:${payload.id}`);
          return { error: null };
        }),
      }),
    } as unknown as SupabaseClient;

    const tab = makeTab('t1');
    const entry = makeEntry('e1', 't1', 'Offline entry');

    // Enqueue entry BEFORE tab to verify flushOutbox reorders tabs first
    await db.transaction('rw', db.tabs, db.entries, db.outbox, async () => {
      await db.entries.put(entry);
      await enqueueOutbox(db, {
        table: 'entries',
        row_id: entry.id,
        op: 'upsert',
        payload: entry,
        updated_at: entry.updated_at,
        created_at: entry.created_at,
      });

      await db.tabs.put(tab);
      await enqueueOutbox(db, {
        table: 'tabs',
        row_id: tab.id,
        op: 'upsert',
        payload: tab,
        updated_at: tab.updated_at,
        created_at: tab.created_at,
      });
    });

    const result = await flushOutbox(db, mockClient, 'u1');
    expect(result).toEqual({ flushed: 2, failed: 0, lastError: null });
    expect(calls).toEqual(['tabs:t1', 'entries:e1']);
    expect(await db.outbox.count()).toBe(0);
  });

  it('retains failed items in outbox and increments attempts', async () => {
    const mockClient = {
      from: () => ({
        upsert: vi.fn(async () => ({ error: { message: 'Network down' } })),
      }),
    } as unknown as SupabaseClient;

    const entry = makeEntry('e1', 't1', 'Retry me');
    await enqueueOutbox(db, {
      table: 'entries',
      row_id: entry.id,
      op: 'upsert',
      payload: entry,
      updated_at: entry.updated_at,
      created_at: entry.created_at,
    });

    const result = await flushOutbox(db, mockClient, 'u1');
    expect(result.flushed).toBe(0);
    expect(result.failed).toBe(1);
    expect(result.lastError).toBe('Network down');

    const remaining = await db.outbox.toArray();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.attempts).toBe(1);
    expect(remaining[0]?.last_error).toBe('Network down');
  });

  it('applies LWW by updated_at and protects newer pending outbox edits', async () => {
    const localNewer = makeEntry('e1', 't1', 'Local v2', '2026-12-03T02:00:00.000Z');
    await db.entries.put(localNewer);

    // Stale incoming row should be ignored
    const staleIncoming = makeEntry('e1', 't1', 'Server v1', '2026-12-03T01:30:00.000Z');
    const appliedStale = await applyIncomingEntries(db, [staleIncoming]);
    expect(appliedStale).toBe(0);
    expect((await db.entries.get('e1'))?.content).toBe('Local v2');

    // Newer incoming row should win when no pending outbox item blocks it
    const newerIncoming = makeEntry('e1', 't1', 'Server v3', '2026-12-03T03:00:00.000Z');
    const appliedNewer = await applyIncomingEntries(db, [newerIncoming]);
    expect(appliedNewer).toBe(1);
    expect((await db.entries.get('e1'))?.content).toBe('Server v3');

    // Pending outbox edit with newer/equal timestamp blocks older/equal server update
    const pendingLocal = makeEntry('e1', 't1', 'Local pending v4', '2026-12-03T04:00:00.000Z');
    await db.entries.put(pendingLocal);
    await enqueueOutbox(db, {
      table: 'entries',
      row_id: 'e1',
      op: 'upsert',
      payload: pendingLocal,
      updated_at: pendingLocal.updated_at,
      created_at: pendingLocal.created_at,
    });

    const blockedIncoming = makeEntry('e1', 't1', 'Server stale', '2026-12-03T03:59:00.000Z');
    expect(await applyIncomingEntries(db, [blockedIncoming])).toBe(0);
    expect((await db.entries.get('e1'))?.content).toBe('Local pending v4');
  });
});
