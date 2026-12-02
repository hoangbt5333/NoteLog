import { useEffect, useState, type FormEvent } from 'react';
import { Check, X } from 'lucide-react';
import { DEFAULT_TAB_COLOR, TAB_COLORS } from '../../lib/colors';

interface TabModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialName?: string;
  initialColor?: string | null;
  onSave: (name: string, color: string) => void;
  onClose: () => void;
}

export function TabModal({
  open,
  mode,
  initialName = '',
  initialColor = DEFAULT_TAB_COLOR,
  onSave,
  onClose,
}: TabModalProps) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor ?? DEFAULT_TAB_COLOR);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setColor(initialColor ?? DEFAULT_TAB_COLOR);
    }
  }, [open, initialName, initialColor]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    onSave(trimmed, color);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tab-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2
            id="tab-modal-title"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            {mode === 'create' ? 'Tạo tab mới' : 'Chỉnh sửa tab'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="tab-name-input"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Tên dự án / công việc
            </label>
            <input
              id="tab-name-input"
              type="text"
              autoFocus
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ví dụ: Dự án NoteLog, Việc cá nhân..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>

          <div>
            <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
              Màu nhãn
            </span>
            <div className="flex flex-wrap gap-2">
              {TAB_COLORS.map((c) => {
                const selected = color === c.hex;
                return (
                  <button
                    key={c.id}
                    type="button"
                    title={c.label}
                    aria-label={`Chọn màu ${c.label}`}
                    onClick={() => setColor(c.hex)}
                    style={{ backgroundColor: c.hex }}
                    className={`flex h-7 w-7 items-center justify-center rounded-full text-white transition ${
                      selected ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : 'opacity-80 hover:opacity-100'
                    }`}
                  >
                    {selected && <Check className="h-3.5 w-3.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Huỷ
            </button>
            <button
              type="submit"
              disabled={!name.trim()}
              className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {mode === 'create' ? 'Tạo tab' : 'Lưu'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
