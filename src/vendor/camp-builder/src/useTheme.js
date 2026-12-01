import { useCallback, useEffect, useState } from 'react';

const LS_KEY = 'camp-builder:theme';
const apply = (mode) => {
  document.documentElement.setAttribute('data-theme', mode);
};

function initial() {
  try {
    const saved = localStorage.getItem(LS_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* iframe 禁用存储时忽略 */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * 亮/暗主题切换：写 <html data-theme>，并持久化到 localStorage。
 * 首次无记录时跟随系统偏好。
 */
export function useTheme() {
  const [theme, setTheme] = useState(initial);

  useEffect(() => { apply(theme); }, [theme]);

  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(LS_KEY, next); } catch { /* ignore */ }
      return next;
    });
  }, []);

  return [theme, toggle];
}
