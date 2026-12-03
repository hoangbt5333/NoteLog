import { formatAbsoluteTimestamp, formatDayGroupLabel, toLocalDateKey } from './date';
import type { EntryRecord, TabRecord } from '../types/database';

function slugifyFilename(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'notelog';
}

function renderTabMarkdownSection(tab: TabRecord, tabEntries: EntryRecord[]): string {
  const sorted = [...tabEntries]
    .filter((e) => e.deleted_at === null)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0));

  const lines: string[] = [`# ${tab.name}${tab.archived ? ' (Đã lưu trữ)' : ''}`, ''];

  if (sorted.length === 0) {
    lines.push('_Chưa có ghi chú nào._', '');
    return lines.join('\n');
  }

  let currentDay = '';
  for (const entry of sorted) {
    const dayKey = toLocalDateKey(entry.created_at);
    if (dayKey !== currentDay) {
      currentDay = dayKey;
      lines.push(`## ${formatDayGroupLabel(dayKey)}`, '');
    }

    const flags: string[] = [];
    if (entry.pinned) flags.push('Đã ghim');
    if (entry.edited_at) flags.push('đã sửa');
    const flagSuffix = flags.length > 0 ? ` · _(${flags.join(', ')})_` : '';

    lines.push(`### ${formatAbsoluteTimestamp(entry.created_at)}${flagSuffix}`, '');
    lines.push(entry.content, '');
  }

  return lines.join('\n');
}

export function formatTabMarkdown(tab: TabRecord, entries: EntryRecord[]): string {
  return renderTabMarkdownSection(tab, entries);
}

export function formatAllMarkdown(tabs: TabRecord[], entries: EntryRecord[]): string {
  const activeOrArchived = tabs.filter((t) => t.deleted_at === null);
  const byTab = new Map<string, EntryRecord[]>();
  for (const e of entries) {
    if (e.deleted_at !== null) continue;
    const list = byTab.get(e.tab_id) ?? [];
    list.push(e);
    byTab.set(e.tab_id, list);
  }

  const header = `# NoteLog — Toàn bộ ghi chú\n\nXuất lúc: ${formatAbsoluteTimestamp(new Date().toISOString())}\n\n---\n\n`;
  if (activeOrArchived.length === 0) {
    return `${header}_Không có dữ liệu._\n`;
  }

  const body = activeOrArchived
    .map((tab) => renderTabMarkdownSection(tab, byTab.get(tab.id) ?? []))
    .join('\n---\n\n');

  return `${header}${body}`;
}

export function formatTabJson(tab: TabRecord, entries: EntryRecord[]): string {
  const cleanEntries = entries
    .filter((e) => e.tab_id === tab.id && e.deleted_at === null)
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  return JSON.stringify(
    {
      app: 'NoteLog',
      exported_at: new Date().toISOString(),
      tab,
      entries: cleanEntries,
    },
    null,
    2,
  );
}

export function formatAllJson(tabs: TabRecord[], entries: EntryRecord[]): string {
  const cleanTabs = tabs.filter((t) => t.deleted_at === null);
  const tabIds = new Set(cleanTabs.map((t) => t.id));
  const cleanEntries = entries
    .filter((e) => e.deleted_at === null && tabIds.has(e.tab_id))
    .sort((a, b) => (a.created_at < b.created_at ? -1 : 1));

  return JSON.stringify(
    {
      app: 'NoteLog',
      exported_at: new Date().toISOString(),
      tabs: cleanTabs,
      entries: cleanEntries,
    },
    null,
    2,
  );
}

export function buildExportFilename(prefix: string, ext: 'md' | 'json'): string {
  const datePart = toLocalDateKey(new Date().toISOString());
  return `${slugifyFilename(prefix)}-${datePart}.${ext}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
