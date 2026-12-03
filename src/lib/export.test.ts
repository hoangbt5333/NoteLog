import { describe, expect, it } from 'vitest';
import { formatAllJson, formatAllMarkdown, formatTabJson, formatTabMarkdown } from './export';
import type { EntryRecord, TabRecord } from '../types/database';

const tab: TabRecord = {
  id: 't1',
  user_id: 'u1',
  name: 'Dự án NoteLog',
  color: '#4f46e5',
  position: 'a0',
  archived: false,
  created_at: '2026-12-03T01:00:00.000Z',
  updated_at: '2026-12-03T01:00:00.000Z',
  deleted_at: null,
};

const entries: EntryRecord[] = [
  {
    id: 'e1',
    user_id: 'u1',
    tab_id: 't1',
    content: 'Ghi chú **Markdown**',
    pinned: true,
    created_at: '2026-12-03T02:00:00.000Z',
    updated_at: '2026-12-03T02:05:00.000Z',
    edited_at: '2026-12-03T02:05:00.000Z',
    deleted_at: null,
  },
  {
    id: 'e2',
    user_id: 'u1',
    tab_id: 't1',
    content: 'Đã xoá',
    pinned: false,
    created_at: '2026-12-03T03:00:00.000Z',
    updated_at: '2026-12-03T03:00:00.000Z',
    edited_at: null,
    deleted_at: '2026-12-03T03:10:00.000Z',
  },
];

describe('export utilities', () => {
  it('exports a tab as Markdown excluding soft-deleted entries', () => {
    const md = formatTabMarkdown(tab, entries);
    expect(md).toContain('# Dự án NoteLog');
    expect(md).toContain('Ghi chú **Markdown**');
    expect(md).toContain('Đã ghim, đã sửa');
    expect(md).not.toContain('Đã xoá');
  });

  it('exports a tab and all data as valid JSON excluding tombstones', () => {
    const tabJson = JSON.parse(formatTabJson(tab, entries)) as {
      tab: TabRecord;
      entries: EntryRecord[];
    };
    expect(tabJson.tab.id).toBe('t1');
    expect(tabJson.entries).toHaveLength(1);

    const allJson = JSON.parse(formatAllJson([tab], entries)) as {
      tabs: TabRecord[];
      entries: EntryRecord[];
    };
    expect(allJson.tabs).toHaveLength(1);
    expect(allJson.entries).toHaveLength(1);

    const allMd = formatAllMarkdown([tab], entries);
    expect(allMd).toContain('NoteLog — Toàn bộ ghi chú');
  });
});
