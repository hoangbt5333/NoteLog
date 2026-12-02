import { useEffect, useState, type KeyboardEvent } from 'react';
import { Check, Pencil, Pin, PinOff, Trash2, X } from 'lucide-react';
import { MarkdownContent } from '../../components/MarkdownContent';
import { formatEntryTimestamp } from '../../lib/date';
import { cn } from '../../lib/utils';
import type { EntryRecord } from '../../types/database';

interface EntryItemProps {
  entry: EntryRecord;
  nowMs: number;
  highlighted?: boolean;
  onUpdate: (id: string, content: string) => Promise<void>;
  onTogglePin: (id: string) => Promise<void>;
  onDelete: (entry: EntryRecord) => void;
}

export function EntryItem({
  entry,
  nowMs,
  highlighted = false,
  onUpdate,
  onTogglePin,
  onDelete,
}: EntryItemProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(entry.content);

  useEffect(() => {
    if (!editing) {
      setDraft(entry.content);
    }
  }, [entry.content, editing]);

  const isEdited = Boolean(entry.edited_at);

  const handleSave = async () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    await onUpdate(entry.id, trimmed);
    setEditing(false);
  };

  const handleEditKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setDraft(entry.content);
      setEditing(false);
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      void handleSave();
    }
  };

  return (
    <article
      id={`entry-${entry.id}`}
      className={cn(
        'group rounded-2xl border bg-white px-4 py-3 transition dark:bg-slate-900',
        entry.pinned
          ? 'border-amber-300/80 bg-amber-50/40 dark:border-amber-700/50 dark:bg-amber-950/20'
          : 'border-slate-200/90 dark:border-slate-800',
        highlighted && 'ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-slate-950',
      )}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <time dateTime={entry.created_at}>{formatEntryTimestamp(entry.created_at, nowMs)}</time>
          {isEdited && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              (đã sửa)
            </span>
          )}
          {entry.pinned && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-900/50 dark:text-amber-300">
              <Pin className="h-3 w-3" />
              Đã ghim
            </span>
          )}
        </div>

        {!editing && (
          <div className="flex items-center gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
            <button
              type="button"
              onClick={() => void onTogglePin(entry.id)}
              title={entry.pinned ? 'Bỏ ghim' : 'Ghim ghi chú'}
              aria-label={entry.pinned ? 'Bỏ ghim ghi chú' : 'Ghim ghi chú'}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-amber-600 dark:hover:bg-slate-800 dark:hover:text-amber-400"
            >
              {entry.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(entry.content);
                setEditing(true);
              }}
              title="Sửa ghi chú"
              aria-label="Sửa ghi chú"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(entry)}
              title="Xoá ghi chú"
              aria-label="Xoá ghi chú"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {editing ? (
        <div className="space-y-2">
          <textarea
            autoFocus
            rows={3}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleEditKeyDown}
            className="w-full rounded-xl border border-indigo-400 bg-slate-50 p-2.5 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-indigo-500/20 dark:border-indigo-500/60 dark:bg-slate-950 dark:text-slate-100"
          />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400">Ctrl/Cmd + Enter để lưu · Esc để huỷ</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDraft(entry.content);
                  setEditing(false);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <X className="h-3.5 w-3.5" />
                Huỷ
              </button>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={!draft.trim()}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                Lưu
              </button>
            </div>
          </div>
        </div>
      ) : (
        <MarkdownContent content={entry.content} />
      )}
    </article>
  );
}
