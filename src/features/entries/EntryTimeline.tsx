import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, Pin, PinOff } from 'lucide-react';
import { MarkdownContent } from '../../components/MarkdownContent';
import { formatDayGroupLabel, formatEntryTimestamp, toLocalDateKey } from '../../lib/date';
import type { EntryRecord } from '../../types/database';
import { EntryItem } from './EntryItem';

interface EntryTimelineProps {
  tabId: string;
  entries: EntryRecord[];
  highlightedEntryId?: string | null;
  onUpdateEntry: (id: string, content: string) => Promise<void>;
  onTogglePinEntry: (id: string) => Promise<void>;
  onDeleteEntry: (entry: EntryRecord) => void;
}

export function EntryTimeline({
  tabId,
  entries,
  highlightedEntryId = null,
  onUpdateEntry,
  onTogglePinEntry,
  onDeleteEntry,
}: EntryTimelineProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const prevTabIdRef = useRef<string | null>(null);
  const prevCountRef = useRef<number>(0);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pinnedOpen, setPinnedOpen] = useState(false);

  // Refresh relative timestamps every 60s
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Auto-scroll to bottom on tab switch or new entry appended
  useEffect(() => {
    if (highlightedEntryId) return;
    const isTabChanged = prevTabIdRef.current !== tabId;
    const isAppended = entries.length > prevCountRef.current;

    if (isTabChanged || isAppended) {
      bottomRef.current?.scrollIntoView({
        behavior: isTabChanged ? 'auto' : 'smooth',
        block: 'end',
      });
    }

    prevTabIdRef.current = tabId;
    prevCountRef.current = entries.length;
  }, [tabId, entries.length, highlightedEntryId]);

  // Scroll to highlighted entry when jumping from search/pinned
  useEffect(() => {
    if (!highlightedEntryId) return;
    const el = document.getElementById(`entry-${highlightedEntryId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedEntryId, entries.length]);

  const pinnedEntries = useMemo(() => entries.filter((e) => e.pinned), [entries]);
  const latestPinned = pinnedEntries[pinnedEntries.length - 1];

  const groupedByDay = useMemo(() => {
    const groups: Array<{ dateKey: string; label: string; items: EntryRecord[] }> = [];
    const now = new Date();
    for (const entry of entries) {
      const dateKey = toLocalDateKey(entry.created_at);
      const lastGroup = groups[groups.length - 1];
      if (!lastGroup || lastGroup.dateKey !== dateKey) {
        groups.push({
          dateKey,
          label: formatDayGroupLabel(dateKey, now),
          items: [entry],
        });
      } else {
        lastGroup.items.push(entry);
      }
    }
    return groups;
  }, [entries]);

  const jumpToEntry = (entryId: string) => {
    const el = document.getElementById(`entry-${entryId}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {pinnedEntries.length > 0 && (
        <div className="shrink-0 border-b border-amber-200/80 bg-amber-50/90 px-3 py-2 backdrop-blur-[2px] dark:border-amber-900/50 dark:bg-amber-950/50 sm:px-6">
          <div className="mx-auto max-w-3xl">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPinnedOpen((v) => !v)}
                className="flex min-w-0 flex-1 items-center gap-2 text-left text-xs font-semibold text-amber-800 dark:text-amber-300"
              >
                <Pin className="h-3.5 w-3.5 shrink-0" />
                <span className="shrink-0">Đã ghim ({pinnedEntries.length})</span>
                {!pinnedOpen && latestPinned && (
                  <span className="truncate font-normal text-amber-700/90 dark:text-amber-200/80">
                    — {latestPinned.content.replace(/\s+/g, ' ')}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setPinnedOpen((v) => !v)}
                aria-label={pinnedOpen ? 'Thu gọn ghi chú đã ghim' : 'Mở rộng ghi chú đã ghim'}
                className="rounded p-0.5 text-amber-700 hover:bg-amber-200/50 dark:text-amber-300 dark:hover:bg-amber-900/50"
              >
                {pinnedOpen ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
              </button>
            </div>

            {pinnedOpen && (
              <ul className="mt-2 max-h-52 space-y-2 overflow-y-auto border-t border-amber-200/70 pt-2 dark:border-amber-900/40">
                {pinnedEntries.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-start justify-between gap-2 rounded-xl border border-amber-200/80 bg-white/80 px-3 py-2 dark:border-amber-900/40 dark:bg-slate-900/70"
                  >
                    <button
                      type="button"
                      onClick={() => jumpToEntry(p.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="mb-0.5 text-[11px] text-slate-400 dark:text-slate-500">
                        {formatEntryTimestamp(p.created_at, nowMs)}
                      </div>
                      <MarkdownContent content={p.content} className="text-xs" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onTogglePinEntry(p.id)}
                      title="Bỏ ghim"
                      aria-label="Bỏ ghim ghi chú"
                      className="shrink-0 rounded-lg p-1 text-amber-700 hover:bg-amber-100 dark:text-amber-300 dark:hover:bg-amber-900/50"
                    >
                      <PinOff className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-3 py-4 sm:px-6">
        <div className="mx-auto max-w-3xl space-y-5">
          {entries.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Chưa có ghi chú nào trong tab này
              </p>
              <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
                Nhập nội dung bên dưới và nhấn Enter để ghi lại dòng nhật ký đầu tiên.
              </p>
            </div>
          ) : (
            groupedByDay.map((group) => (
              <section key={group.dateKey} className="space-y-2.5">
                <div className="sticky top-0 z-10 flex justify-center py-1">
                  <span className="rounded-full border border-slate-200 bg-slate-100/90 px-3 py-0.5 text-[11px] font-medium text-slate-600 backdrop-blur-[2px] dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300">
                    {group.label}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {group.items.map((entry) => (
                    <EntryItem
                      key={entry.id}
                      entry={entry}
                      nowMs={nowMs}
                      highlighted={entry.id === highlightedEntryId}
                      onUpdate={onUpdateEntry}
                      onTogglePin={onTogglePinEntry}
                      onDelete={onDeleteEntry}
                    />
                  ))}
                </div>
              </section>
            ))
          )}

          <div ref={bottomRef} />
        </div>
      </div>
    </div>
  );
}
