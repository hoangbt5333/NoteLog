import { describe, expect, it } from 'vitest';
import {
  EntrySearchIndex,
  buildHighlightSegments,
  normalizeVietnamese,
} from './search';
import type { EntryRecord, TabRecord } from '../types/database';

const makeTab = (id: string, name: string): TabRecord => ({
  id,
  user_id: 'u1',
  name,
  color: '#4f46e5',
  position: 'a0',
  archived: false,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  deleted_at: null,
});

const makeEntry = (
  id: string,
  tabId: string,
  content: string,
  opts: Partial<EntryRecord> = {},
): EntryRecord => ({
  id,
  user_id: 'u1',
  tab_id: tabId,
  content,
  pinned: false,
  created_at: '2026-12-02T10:00:00.000Z',
  updated_at: '2026-12-02T10:00:00.000Z',
  edited_at: null,
  deleted_at: null,
  ...opts,
});

describe('Vietnamese normalization & search', () => {
  it('strips Vietnamese diacritics and normalizes đ/Đ', () => {
    expect(normalizeVietnamese('Công việc hôm nay — Đã hoàn thành')).toBe(
      'cong viec hom nay — da hoan thanh',
    );
    expect(normalizeVietnamese('Đà Nẵng, Đồng Nai, Ă Â Ê Ô Ơ Ư')).toBe(
      'da nang, dong nai, a a e o o u',
    );
  });

  it('matches accented entries using unaccented and fuzzy queries and ranks stronger matches first', () => {
    const index = new EntrySearchIndex();
    const tabs = new Map<string, TabRecord>([
      ['t1', makeTab('t1', 'Dự án NoteLog')],
      ['t2', makeTab('t2', 'Việc nhà')],
    ]);

    const entries = [
      makeEntry('e1', 't1', 'Họp công việc đầu tuần về kiến trúc'),
      makeEntry('e2', 't1', 'Công việc quan trọng: công việc triển khai tìm kiếm'),
      makeEntry('e3', 't2', 'Mua đồ ăn tối'),
    ];

    index.syncWithEntries(entries, tabs);

    const hits = index.search('cong viec');
    expect(hits.map((h) => h.id)).toEqual(['e2', 'e1']);
    expect(hits[0]!.rank).toBeGreaterThanOrEqual(hits[1]!.rank);

    // Fuzzy typo tolerance
    const fuzzyHits = index.search('trieen khai');
    expect(fuzzyHits.some((h) => h.id === 'e2')).toBe(true);
  });

  it('updates incrementally on add, edit, and soft-delete', () => {
    const index = new EntrySearchIndex();
    const tabs = new Map<string, TabRecord>([['t1', makeTab('t1', 'Chung')]]);

    const e1 = makeEntry('e1', 't1', 'Ghi chú ban đầu');
    index.syncWithEntries([e1], tabs);
    expect(index.size).toBe(1);
    expect(index.search('ban dau')).toHaveLength(1);

    // Update entry
    const e1Updated = makeEntry('e1', 't1', 'Nội dung đã cập nhật mới', {
      updated_at: '2026-12-02T11:00:00.000Z',
    });
    index.syncWithEntries([e1Updated], tabs);
    expect(index.search('ban dau')).toHaveLength(0);
    expect(index.search('cap nhat')).toHaveLength(1);

    // Soft-delete entry
    const e1Deleted = { ...e1Updated, deleted_at: '2026-12-02T12:00:00.000Z' };
    index.syncWithEntries([e1Deleted], tabs);
    expect(index.size).toBe(0);
    expect(index.search('cap nhat')).toHaveLength(0);
  });

  it('filters by tabId, pinnedOnly, and date range', () => {
    const index = new EntrySearchIndex();
    const tabs = new Map<string, TabRecord>([
      ['t1', makeTab('t1', 'Tab 1')],
      ['t2', makeTab('t2', 'Tab 2')],
    ]);

    const entries = [
      makeEntry('e1', 't1', 'Báo cáo tuần', {
        pinned: true,
        created_at: '2026-12-01T08:00:00.000Z',
      }),
      makeEntry('e2', 't2', 'Báo cáo tháng', {
        pinned: false,
        created_at: '2026-12-03T08:00:00.000Z',
      }),
    ];

    index.syncWithEntries(entries, tabs);

    expect(index.search('bao cao', { tabId: 't2' }).map((r) => r.id)).toEqual(['e2']);
    expect(index.search('bao cao', { pinnedOnly: true }).map((r) => r.id)).toEqual(['e1']);
    expect(index.search('', { fromDate: '2026-12-02', toDate: '2026-12-03' }).map((r) => r.id)).toEqual([
      'e2',
    ]);
  });

  it('highlights accented Vietnamese matches for unaccented queries', () => {
    const segments = buildHighlightSegments('Hoàn thành công việc hôm nay', 'cong viec');
    const matchedTexts = segments.filter((s) => s.match).map((s) => s.text);
    expect(matchedTexts).toEqual(['công', 'việc']);
  });
});
