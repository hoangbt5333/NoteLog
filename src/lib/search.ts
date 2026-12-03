import MiniSearch from 'minisearch';
import type { EntryRecord, SearchResult, TabRecord } from '../types/database';

export interface SearchFilters {
  tabId?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  pinnedOnly?: boolean;
  limit?: number;
}

interface IndexedEntryDoc {
  id: string;
  tab_id: string;
  tabName: string;
  tabColor: string | null;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/**
 * Normalizes Vietnamese text for diacritic-insensitive search:
 * NFD decomposition, strip combining marks, map đ/Đ -> d, lowercase.
 */
export function normalizeVietnamese(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function tokenizeVietnamese(input: string): string[] {
  return normalizeVietnamese(input)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * Builds a concise snippet with accent-insensitive highlighted match segments.
 */
export function buildHighlightSegments(text: string, query: string, maxLength = 180): HighlightSegment[] {
  const tokens = tokenizeVietnamese(query);
  if (tokens.length === 0) {
    const trimmed = text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
    return [{ text: trimmed, match: false }];
  }

  // Build normalized string with mapping back to original string indices
  let norm = '';
  const origStart: number[] = [];
  const origEnd: number[] = [];

  for (let i = 0; i < text.length; ) {
    const cp = text.codePointAt(i)!;
    const charLen = cp > 0xffff ? 2 : 1;
    const rawChar = text.slice(i, i + charLen);
    const normChar = normalizeVietnamese(rawChar);
    for (let j = 0; j < normChar.length; j++) {
      norm += normChar[j]!;
      origStart.push(i);
      origEnd.push(i + charLen);
    }
    i += charLen;
  }

  const ranges: Array<[number, number]> = [];
  for (const token of tokens) {
    if (!token) continue;
    let searchFrom = 0;
    while (searchFrom < norm.length) {
      const idx = norm.indexOf(token, searchFrom);
      if (idx === -1) break;
      const start = origStart[idx] ?? 0;
      const end = origEnd[idx + token.length - 1] ?? text.length;
      ranges.push([start, end]);
      searchFrom = idx + token.length;
    }
  }

  if (ranges.length === 0) {
    const trimmed = text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
    return [{ text: trimmed, match: false }];
  }

  // Merge overlapping/adjacent ranges
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [ranges[0]!];
  for (let i = 1; i < ranges.length; i++) {
    const prev = merged[merged.length - 1]!;
    const curr = ranges[i]!;
    if (curr[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], curr[1]);
    } else {
      merged.push([curr[0], curr[1]]);
    }
  }

  // Pick a window centered near the first match if text is long
  let winStart = 0;
  let winEnd = text.length;
  if (text.length > maxLength) {
    const firstMatch = merged[0]!;
    winStart = Math.max(0, firstMatch[0] - Math.floor(maxLength / 3));
    winEnd = Math.min(text.length, winStart + maxLength);
    if (winEnd - winStart < maxLength) {
      winStart = Math.max(0, winEnd - maxLength);
    }
  }

  const segments: HighlightSegment[] = [];
  if (winStart > 0) {
    segments.push({ text: '…', match: false });
  }

  let cursor = winStart;
  for (const [mStart, mEnd] of merged) {
    if (mEnd <= winStart || mStart >= winEnd) continue;
    const clampedStart = Math.max(mStart, winStart);
    const clampedEnd = Math.min(mEnd, winEnd);
    if (clampedStart > cursor) {
      segments.push({ text: text.slice(cursor, clampedStart), match: false });
    }
    if (clampedEnd > clampedStart) {
      segments.push({ text: text.slice(clampedStart, clampedEnd), match: true });
    }
    cursor = Math.max(cursor, clampedEnd);
  }

  if (cursor < winEnd) {
    segments.push({ text: text.slice(cursor, winEnd), match: false });
  }

  if (winEnd < text.length) {
    segments.push({ text: '…', match: false });
  }

  return segments;
}

function matchesDateAndFilters(doc: IndexedEntryDoc, filters: SearchFilters): boolean {
  if (filters.tabId && doc.tab_id !== filters.tabId) return false;
  if (filters.pinnedOnly && !doc.pinned) return false;

  if (filters.fromDate) {
    const fromMs = Date.parse(`${filters.fromDate}T00:00:00.000`);
    if (!Number.isNaN(fromMs) && Date.parse(doc.created_at) < fromMs) return false;
  }

  if (filters.toDate) {
    const toMs = Date.parse(`${filters.toDate}T23:59:59.999`);
    if (!Number.isNaN(toMs) && Date.parse(doc.created_at) > toMs) return false;
  }

  return true;
}

/**
 * Incremental MiniSearch wrapper synced from Dexie changes without full rebuilds.
 */
export class EntrySearchIndex {
  private miniSearch: MiniSearch<IndexedEntryDoc>;
  private indexedMeta = new Map<string, { updatedAt: string; tabName: string; tabColor: string | null }>();
  private docsById = new Map<string, IndexedEntryDoc>();

  constructor() {
    this.miniSearch = new MiniSearch<IndexedEntryDoc>({
      fields: ['content', 'tabName'],
      storeFields: ['id', 'tab_id', 'tabName', 'tabColor', 'content', 'pinned', 'created_at', 'updated_at'],
      tokenize: tokenizeVietnamese,
      processTerm: (term) => normalizeVietnamese(term),
    });
  }

  get size(): number {
    return this.docsById.size;
  }

  /**
   * Incrementally adds, updates, and discards documents based on Dexie state.
   */
  syncWithEntries(entries: EntryRecord[], tabsById: Map<string, TabRecord>): void {
    const incomingIds = new Set<string>();

    for (const entry of entries) {
      if (entry.deleted_at !== null) continue;
      const tab = tabsById.get(entry.tab_id);
      if (!tab || tab.deleted_at !== null) continue;

      incomingIds.add(entry.id);
      const tabName = tab.name;
      const tabColor = tab.color;
      const prev = this.indexedMeta.get(entry.id);

      const doc: IndexedEntryDoc = {
        id: entry.id,
        tab_id: entry.tab_id,
        tabName,
        tabColor,
        content: entry.content,
        pinned: entry.pinned,
        created_at: entry.created_at,
        updated_at: entry.updated_at,
      };

      if (!prev) {
        this.miniSearch.add(doc);
        this.indexedMeta.set(entry.id, { updatedAt: entry.updated_at, tabName, tabColor });
        this.docsById.set(entry.id, doc);
      } else if (
        prev.updatedAt !== entry.updated_at ||
        prev.tabName !== tabName ||
        prev.tabColor !== tabColor
      ) {
        this.miniSearch.replace(doc);
        this.indexedMeta.set(entry.id, { updatedAt: entry.updated_at, tabName, tabColor });
        this.docsById.set(entry.id, doc);
      }
    }

    for (const existingId of this.indexedMeta.keys()) {
      if (!incomingIds.has(existingId)) {
        this.miniSearch.discard(existingId);
        this.indexedMeta.delete(existingId);
        this.docsById.delete(existingId);
      }
    }
  }

  search(query: string, filters: SearchFilters = {}): SearchResult[] {
    const trimmed = query.trim();
    const limit = filters.limit ?? 50;

    if (!trimmed) {
      const hasAnyFilter = Boolean(
        filters.tabId || filters.fromDate || filters.toDate || filters.pinnedOnly,
      );
      if (!hasAnyFilter) return [];

      return Array.from(this.docsById.values())
        .filter((doc) => matchesDateAndFilters(doc, filters))
        .sort((a, b) => (a.created_at > b.created_at ? -1 : a.created_at < b.created_at ? 1 : 0))
        .slice(0, limit)
        .map((doc) => ({
          id: doc.id,
          tab_id: doc.tab_id,
          tab_name: doc.tabName,
          tab_color: doc.tabColor,
          content: doc.content,
          pinned: doc.pinned,
          created_at: doc.created_at,
          updated_at: doc.updated_at,
          rank: 1,
          snippet: doc.content.slice(0, 180),
          source: 'local',
        }));
    }

    const finalHits = this.miniSearch.search(trimmed, {
      prefix: true,
      fuzzy: (term) => (term.length > 3 ? 0.25 : false),
      combineWith: 'AND',
      boost: { content: 2, tabName: 1 },
    });

    const results: SearchResult[] = [];
    for (const hit of finalHits) {
      const doc = this.docsById.get(String(hit.id));
      if (!doc || !matchesDateAndFilters(doc, filters)) continue;

      results.push({
        id: doc.id,
        tab_id: doc.tab_id,
        tab_name: doc.tabName,
        tab_color: doc.tabColor,
        content: doc.content,
        pinned: doc.pinned,
        created_at: doc.created_at,
        updated_at: doc.updated_at,
        rank: hit.score,
        snippet: doc.content,
        source: 'local',
      });

      if (results.length >= limit) break;
    }

    return results;
  }
}
