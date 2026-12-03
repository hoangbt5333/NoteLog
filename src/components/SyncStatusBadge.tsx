import { AlertCircle, CheckCircle2, Loader2, WifiOff } from 'lucide-react';
import type { SyncState } from '../features/sync/useSync';

interface SyncStatusBadgeProps {
  online: boolean;
  status: SyncState;
  pendingCount: number;
  lastError: string | null;
  onRetry: () => void;
}

export function SyncStatusBadge({
  online,
  status,
  pendingCount,
  lastError,
  onRetry,
}: SyncStatusBadgeProps) {
  if (!online) {
    return (
      <span
        title="Đang ngoại tuyến — thay đổi sẽ tự động đồng bộ khi có mạng"
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/50 dark:text-amber-300"
      >
        <WifiOff className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Ngoại tuyến</span>
        {pendingCount > 0 && <span>({pendingCount})</span>}
      </span>
    );
  }

  if (status === 'syncing') {
    return (
      <span
        title="Đang đồng bộ dữ liệu..."
        className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-700 dark:border-indigo-900/50 dark:bg-indigo-950/50 dark:text-indigo-300"
      >
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        <span className="hidden sm:inline">Đang đồng bộ</span>
      </span>
    );
  }

  if (status === 'error') {
    return (
      <button
        type="button"
        onClick={onRetry}
        title={lastError ?? 'Lỗi đồng bộ — bấm để thử lại'}
        className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-900/50"
      >
        <AlertCircle className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Thử lại</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onRetry}
      title="Đã đồng bộ — bấm để kiểm tra cập nhật"
      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 transition hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
    >
      <CheckCircle2 className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">
        {pendingCount > 0 ? `Chờ (${pendingCount})` : 'Đã đồng bộ'}
      </span>
    </button>
  );
}
