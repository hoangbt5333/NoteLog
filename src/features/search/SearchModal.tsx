import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { Calendar, Cloud, Filter, Loader2, Pin, Search, X } from 'lucide-react';
import { DEFAULT_TAB_COLOR } from '../../lib/colors';
import { formatAbsoluteTimestamp } from '../../lib/date';
import { buildHighlightSegments, type SearchFilters } from '../../lib/search';
import type { SearchResult, TabRecord } from '../../types/database';
import { useSearch } from './useSearch';

interface SearchModalProps {
  open: boolean;
  userId: string;
  tabs: TabRecord[];
  onClose: () => void;
  onSelectResult: (tabId: string, entryId: string) => void;
}

export function SearchModal({
  open,
  userId,
  tabs,
  onClose,
  onSelectResult,
}: SearchModalProps) {
  const [query, setQuery] = useState('');
  const [tabId, setTabId] = useState<string>('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const filters: SearchFilters = useMemo(
    () => ({
      tabId: tabId || null,
      fromDate: fromDate || null,
      toDate: toDate || null,
      pinnedOnly,
    }),
    [tabId, fromDate, toDate, pinnedOnly],
  );

  const { results, debouncedQuery, isSearchingServer } = useSearch(userId, query, filters, open);

  useEffect(() => {
    setActiveIndex(0);
  }, [results.length, debouncedQuery]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const hasActiveFilters = Boolean(tabId || fromDate || toDate || pinnedOnly);

  const clearFilters = () => {
    setTabId('');
    setFromDate('');
    setToDate('');
    setPinnedOnly(false);
  };

  const handleSelect = (result: SearchResult) => {
    onSelectResult(result.tab_id, result.id);
    onClose();
  };

  const handleInputKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (results.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      const target = results[activeIndex];
      if (target) {
        e.preventDefault();
        handleSelect(target);
      }
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/50 p-3 pt-12 backdrop-blur-[2px] sm:p-6 sm:pt-20"
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm ghi chú"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input Row */}
        <div className="flex items-center gap-2 border-b border-slate-200 px-3.5 py-3 dark:border-slate-800">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Tìm ghi chú (hỗ trợ không dấu, gõ gần đúng)..."
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-slate-100 dark:placeholder-slate-500"
          />
          {isSearchingServer && (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-500" />
          )}
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-label="Bộ lọc tìm kiếm"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition ${
              showFilters || hasActiveFilters
                ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:border-indigo-500/70 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Filter className="h-3.5 w-3.5" />
            Lọc
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng tìm kiếm"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Filters */}
        {(showFilters || hasActiveFilters) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-950/50">
            <select
              aria-label="Lọc theo tab"
              value={tabId}
              onChange={(e) => setTabId(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">Tất cả tab</option>
              {tabs.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.archived ? ' (Đã lưu trữ)' : ''}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <Calendar className="h-3.5 w-3.5" />
              <span>Từ</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
            </label>

            <label className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <span>Đến</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              />
            </label>

            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition ${
                pinnedOnly
                  ? 'border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Pin className="h-3 w-3" />
              Chỉ đã ghim
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="ml-auto text-xs font-medium text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Xoá lọc
              </button>
            )}
          </div>
        )}

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-2">
          {!debouncedQuery.trim() && !hasActiveFilters ? (
            <div className="px-4 py-10 text-center text-xs text-slate-400 dark:text-slate-500">
              Nhập từ khoá (ví dụ: <code>cong viec</code> sẽ khớp với <strong>công việc</strong>)
              hoặc chọn bộ lọc để tìm nhanh.
            </div>
          ) : results.length === 0 ? (
            <div className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              Không tìm thấy ghi chú phù hợp.
            </div>
          ) : (
            <ul className="space-y-1">
              {results.map((result, idx) => {
                const segments = buildHighlightSegments(result.content, debouncedQuery);
                const selected = idx === activeIndex;

                return (
                  <li key={result.id}>
                    <button
                      type="button"
                      onClick={() => handleSelect(result)}
                      onMouseEnter={() => setActiveIndex(idx)}
                      className={`w-full rounded-xl px-3 py-2.5 text-left transition ${
                        selected
                          ? 'bg-indigo-50 dark:bg-indigo-950/50'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: result.tab_color ?? DEFAULT_TAB_COLOR }}
                          />
                          {result.tab_name}
                        </span>
                        <span>{formatAbsoluteTimestamp(result.created_at)}</span>
                        {result.pinned && (
                          <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400">
                            <Pin className="h-3 w-3" />
                            Đã ghim
                          </span>
                        )}
                        {result.source === 'server' && (
                          <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-[10px] text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                            <Cloud className="h-3 w-3" />
                            Máy chủ
                          </span>
                        )}
                      </div>

                      <p className="line-clamp-2 text-sm text-slate-800 dark:text-slate-100">
                        {segments.map((seg, segIdx) =>
                          seg.match ? (
                            <mark
                              key={segIdx}
                              className="rounded bg-amber-200/80 px-0.5 text-slate-900 dark:bg-amber-500/40 dark:text-amber-100"
                            >
                              {seg.text}
                            </mark>
                          ) : (
                            <span key={segIdx}>{seg.text}</span>
                          ),
                        )}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 px-3.5 py-2 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
          <span>↑↓ để chọn · Enter để mở · Esc để đóng</span>
          <span>{results.length > 0 ? `${results.length} kết quả` : ''}</span>
        </div>
      </div>
    </div>
  );
}
