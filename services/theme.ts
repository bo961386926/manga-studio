import { useEffect, useState } from 'react';

export type StudioTheme = 'light' | 'dark';

const STORAGE_KEY = 'ai_manga_theme';
const EVENT_NAME = 'studio-theme-change';

export function getStudioTheme(): StudioTheme {
  if (typeof window === 'undefined') return 'dark';
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return saved === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

export function setStudioTheme(theme: StudioTheme): void {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('light', theme === 'light');
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.setAttribute('data-theme', theme);
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage quota errors
    }
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: theme }));
  }
}

export function toggleStudioTheme(): StudioTheme {
  const next: StudioTheme = getStudioTheme() === 'dark' ? 'light' : 'dark';
  setStudioTheme(next);
  return next;
}

export function useStudioTheme(): [StudioTheme, (t: StudioTheme) => void, () => void] {
  const [theme, setThemeState] = useState<StudioTheme>(() => getStudioTheme());

  useEffect(() => {
    setStudioTheme(getStudioTheme());
    const handler = (e: Event) => {
      const custom = e as CustomEvent<StudioTheme>;
      setThemeState(custom.detail || getStudioTheme());
    };
    window.addEventListener(EVENT_NAME, handler);
    return () => window.removeEventListener(EVENT_NAME, handler);
  }, []);

  const updateTheme = (next: StudioTheme) => {
    setThemeState(next);
    setStudioTheme(next);
  };

  const toggle = () => {
    const next = toggleStudioTheme();
    setThemeState(next);
  };

  return [theme, updateTheme, toggle];
}
