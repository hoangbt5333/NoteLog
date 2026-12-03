import { useEffect, useState } from 'react';
import { Download, FileJson, FileText, X } from 'lucide-react';
import { db } from '../lib/db';
import {
  buildExportFilename,
  downloadTextFile,
  formatAllJson,
  formatAllMarkdown,
  formatTabJson,
  formatTabMarkdown,
} from '../lib/export';
import type { EntryRecord, TabRecord } from '../types/database';

interface ExportModalProps {
  open: boolean;
  userId: string;
  currentTab: TabRecord | null;
  currentTabEntries: EntryRecord[];
  allTabs: TabRecord[];
  onClose: () => void;
}

export function ExportModal({
  open,
  userId,
  currentTab,
  currentTabEntries,
  allTabs,
  onClose,
}: ExportModalProps) {
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleExportTab = (format: 'md' | 'json') => {
    if (!currentTab) return;
    const content =
      format === 'md'
        ? formatTabMarkdown(currentTab, currentTabEntries)
        : formatTabJson(currentTab, currentTabEntries);
    const filename = buildExportFilename(currentTab.name, format);
    downloadTextFile(
      filename,
      content,
      format === 'md' ? 'text/markdown' : 'application/json',
    );
    onClose();
  };

  const handleExportAll = async (format: 'md' | 'json') => {
    setBusy(true);
    try {
      const allEntries = await db.entries
        .where('user_id')
        .equals(userId)
        .filter((e) => e.deleted_at === null)
        .toArray();
      const content =
        format === 'md'
          ? formatAllMarkdown(allTabs, allEntries)
          : formatAllJson(allTabs, allEntries);
      const filename = buildExportFilename('notelog-all', format);
      downloadTextFile(
        filename,
        content,
        format === 'md' ? 'text/markdown' : 'application/json',
      );
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2
              id="export-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              Xuất dữ liệu ghi chú
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4">
          {currentTab && (
            <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
              <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tab hiện tại: {currentTab.name}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleExportTab('md')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <FileText className="h-4 w-4 text-indigo-500" />
                  Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={() => handleExportTab('json')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <FileJson className="h-4 w-4 text-emerald-500" />
                  JSON (.json)
                </button>
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 p-3.5 dark:border-slate-800">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Toàn bộ dữ liệu ({allTabs.length} tab)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExportAll('md')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <FileText className="h-4 w-4" />
                Markdown (.md)
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleExportAll('json')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-700 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600"
              >
                <FileJson className="h-4 w-4" />
                JSON (.json)
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
