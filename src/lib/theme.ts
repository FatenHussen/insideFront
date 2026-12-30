import { create } from 'zustand';

export type Theme = 'light' | 'dark';
const STORAGE_KEY = 'inside.theme';

function initialTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* storage unavailable */ }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function apply(theme: Theme) {
  document.documentElement.classList.toggle('dark', theme === 'dark');
}

const first = initialTheme();
apply(first);

export const useTheme = create<{ theme: Theme; toggle: () => void }>((set, get) => ({
  theme: first,
  toggle: () => {
    const next: Theme = get().theme === 'dark' ? 'light' : 'dark';
    // Cross-fade the whole page where the browser can; otherwise switch at once.
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(() => apply(next));
    else apply(next);
    try { localStorage.setItem(STORAGE_KEY, next); } catch { /* storage unavailable */ }
    set({ theme: next });
  },
}));
