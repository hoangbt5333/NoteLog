import { useEffect } from 'react';

export function useKeyboardShortcut(
  key: string,
  callback: () => void,
  options: { metaOrCtrl?: boolean } = {},
) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const targetKey = e.key.toLowerCase() === key.toLowerCase();
      if (!targetKey) return;

      if (options.metaOrCtrl && !(e.ctrlKey || e.metaKey)) {
        return;
      }

      e.preventDefault();
      callback();
    };

    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [key, callback, options.metaOrCtrl]);
}
