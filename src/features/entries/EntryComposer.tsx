import { useRef, useState, type KeyboardEvent } from 'react';
import { SendHorizontal } from 'lucide-react';

interface EntryComposerProps {
  tabName: string;
  disabled?: boolean;
  onSubmit: (content: string) => Promise<unknown> | void;
}

export function EntryComposer({ tabName, disabled = false, onSubmit }: EntryComposerProps) {
  const [text, setText] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const resizeTextarea = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  };

  const handleSend = async () => {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    setText('');
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    await onSubmit(trimmed);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <div className="border-t border-slate-200 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900 sm:px-5 sm:py-3">
      <div className="mx-auto max-w-3xl">
        <div className="flex items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 transition focus-within:border-indigo-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-indigo-500/20 dark:border-slate-700 dark:bg-slate-950 dark:focus-within:bg-slate-950">
          <textarea
            ref={textareaRef}
            rows={1}
            disabled={disabled}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              resizeTextarea(e.target);
            }}
            onKeyDown={handleKeyDown}
            placeholder={`Ghi chú vào "${tabName}"...`}
            aria-label={`Ghi chú vào ${tabName}`}
            className="max-h-[180px] min-h-[24px] flex-1 resize-none bg-transparent py-0.5 text-sm text-slate-900 placeholder-slate-400 outline-none dark:text-slate-100 dark:placeholder-slate-500"
          />
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={!text.trim() || disabled}
            aria-label="Gửi ghi chú"
            title="Gửi (Enter)"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <SendHorizontal className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 hidden text-[11px] text-slate-400 dark:text-slate-500 sm:block">
          Enter để gửi · Shift + Enter để xuống dòng · Hỗ trợ Markdown
        </p>
      </div>
    </div>
  );
}
