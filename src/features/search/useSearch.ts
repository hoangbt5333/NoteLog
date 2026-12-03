import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../lib/db';
import { EntrySearchIndex, type SearchFilters } from '../../lib/search';
import { supabase } from '../../lib/supabase';
import type { EntryRecord, SearchResult, TabRecord } from '../../types/database';

interface ServerSearchRow {
  id: string;
  tab_id: string;
  tab_name: string;
  tab_color: string | null;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
  rank: number;
  snippet: string;
}

export function useSearch(
  userId: string | undefined,
  query: string,
  filters: SearchFilters,
  enabled: boolean,
) {
  const indexRef = useRef<EntrySearchIndex>(new EntrySearchIndex());
  const [indexVersion, setIndexVersion] = useState(0);
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  const [serverResults, setServerResults] = useState<SearchResult[]>([]);
  const [isSearchingServer, setIsSearchingServer] = useState(false);
  const requestIdRef = useRef(0);

  // Debounce query by 150ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Live Dexie subscription -> incremental MiniSearch updates
  const dexieSnapshot = useLiveQuery(
    async () => {
      if (!userId) return { entries: [] as EntryRecord[], tabs: [] as TabRecord[], deletedIds: new Set<string>() };
      const [allTabs, allEntries] = await Promise.all([
        db.tabs.where('user_id').equals(userId).toArray(),
        db.entries.where('user_id').equals(userId).toArray(),
      ]);

      const deletedIds = new Set<string>();
      for (const e of allEntries) {
        if (e.deleted_at !== null) deletedIds.add(e.id);
      }

      return {
        tabs: allTabs.filter((t) => t.deleted_at === null),
        entries: allEntries.filter((e) => e.deleted_at === null),
        deletedIds,
      };
    },
    [userId],
  );

  useEffect(() => {
    if (!dexieSnapshot) return;
    const tabsById = new Map(dexieSnapshot.tabs.map((t) => [t.id, t]));
    indexRef.current.syncWithEntries(dexieSnapshot.entries, tabsById);
    setIndexVersion((v) => v + 1);
  }, [dexieSnapshot]);

  // Instant client-side MiniSearch results
  const localResults = useMemo(() => {
    if (!enabled) return [];
    // indexVersion dependency ensures re-evaluation when incremental index updates
    void indexVersion;
    return indexRef.current.search(debouncedQuery, filters);
  }, [enabled, debouncedQuery, filters, indexVersion]);

  // Server-side Postgres fallback (unaccent + pg_trgm + tsvector)
  useEffect(() => {
    const hasFilter = Boolean(
      filters.tabId || filters.fromDate || filters.toDate || filters.pinnedOnly,
    );
    const trimmed = debouncedQuery.trim();

    if (!enabled || !supabase || !userId || (trimmed.length < 2 && !hasFilter)) {
      setServerResults([]);
      setIsSearchingServer(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setServerResults([]);
      setIsSearchingServer(false);
      return;
    }

    const reqId = ++requestIdRef.current;
    setIsSearchingServer(true);

    const run = async () => {
      try {
        const { data, error } = await supabase!.rpc('search_entries', {
          q: trimmed,
          tab: filters.tabId || null,
          from_date: filters.fromDate
            ? new Date(`${filters.fromDate}T00:00:00.000`).toISOString()
            : null,
          to_date: filters.toDate
            ? new Date(`${filters.toDate}T23:59:59.999`).toISOString()
            : null,
          pinned_only: Boolean(filters.pinnedOnly),
          lim: 50,
        });

        if (reqId !== requestIdRef.current) return;
        if (error || !Array.isArray(data)) {
          setServerResults([]);
          return;
        }

        const mapped: SearchResult[] = (data as ServerSearchRow[]).map((row) => ({
          id: row.id,
          tab_id: row.tab_id,
          tab_name: row.tab_name,
          tab_color: row.tab_color,
          content: row.content,
          pinned: row.pinned,
          created_at: row.created_at,
          updated_at: row.updated_at,
          rank: row.rank,
          snippet: row.snippet || row.content,
          source: 'server',
        }));

        setServerResults(mapped);
      } catch {
        if (reqId === requestIdRef.current) {
          setServerResults([]);
        }
      } finally {
        if (reqId === requestIdRef.current) {
          setIsSearchingServer(false);
        }
      }
    };

    void run();
  }, [
    enabled,
    userId,
    debouncedQuery,
    filters.tabId,
    filters.fromDate,
    filters.toDate,
    filters.pinnedOnly,
  ]);

  const results = useMemo(() => {
    const seen = new Set(localResults.map((r) => r.id));
    const deletedIds = dexieSnapshot?.deletedIds ?? new Set<string>();
    const extraServer = serverResults.filter((r) => !seen.has(r.id) && !deletedIds.has(r.id));
    return [...localResults, ...extraServer];
  }, [localResults, serverResults, dexieSnapshot]);

  return {
    results,
    debouncedQuery,
    isSearchingServer,
  };
}
