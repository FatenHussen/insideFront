import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CornerDownLeft, Languages, Moon, Search, Sun } from 'lucide-react';
import { NAV, canSeeNav } from '@/app/navigation';
import { usePermissions, useSession } from '@/features/auth/sessionStore';
import { setLanguage } from '@/i18n';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/cn';

type Item =
  | { kind: 'nav'; id: string; label: string; hint: string; path: string; icon: typeof NAV[0]['items'][0]['icon'] }
  | { kind: 'action'; id: string; label: string; hint: string; run: () => void; icon: typeof Search };

export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const capabilities = useSession((s) => s.capabilities);
  const { theme, toggle } = useTheme();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const items = useMemo<Item[]>(() => {
    const nav: Item[] = NAV.flatMap((group) =>
      group.items
        .filter((it) => canSeeNav(it, capabilities, permissions))
        .map((it) => ({
          kind: 'nav' as const,
          id: it.key,
          label: t(`nav.${it.key}`),
          hint: t(`nav.groups.${group.key}`),
          path: it.path,
          icon: it.icon,
        })),
    );
    const actions: Item[] = [
      {
        kind: 'action',
        id: 'theme',
        label: theme === 'dark' ? t('common.lightMode') : t('common.darkMode'),
        hint: t('common.toggleTheme'),
        run: toggle,
        icon: theme === 'dark' ? Sun : Moon,
      },
      {
        kind: 'action',
        id: 'lang',
        label: t('common.language'),
        hint: i18n.language === 'ar' ? 'English' : 'العربية',
        run: () => setLanguage(i18n.language === 'ar' ? 'en' : 'ar'),
        icon: Languages,
      },
    ];
    const q = query.trim().toLowerCase();
    const all = [...nav, ...actions];
    if (!q) return all;
    return all.filter((item) => `${item.label} ${item.hint}`.toLowerCase().includes(q));
  }, [capabilities, permissions, t, theme, toggle, i18n.language, query]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActive(0);
    const id = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => { setActive(0); }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive((i) => Math.min(items.length - 1, i + 1)); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(0, i - 1)); }
      if (e.key === 'Enter') {
        e.preventDefault();
        const item = items[active];
        if (!item) return;
        if (item.kind === 'nav') navigate(item.path);
        else item.run();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, items, active, navigate, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label={t('common.command')}>
      <button type="button" className="absolute inset-0 bg-[var(--color-backdrop)] backdrop-blur-md" aria-label={t('common.close')} onClick={onClose} />
      <div className="relative w-full max-w-[560px] animate-pop-in overflow-hidden rounded-2xl border border-line bg-raised shadow-[var(--shadow-pop)]">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 shrink-0 text-ink-400" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('common.commandHint')}
            className="h-13 w-full bg-transparent text-[14.5px] text-ink-950 outline-none placeholder:text-ink-400"
          />
          <kbd className="hidden rounded-md border border-line bg-paper px-1.5 py-0.5 text-[10.5px] font-medium text-ink-500 sm:inline">Esc</kbd>
        </div>
        <ul className="max-h-[min(420px,56vh)] overflow-y-auto p-1.5" role="listbox">
          {items.length === 0 && (
            <li className="px-3 py-10 text-center text-[13px] text-ink-500">{t('common.commandEmpty')}</li>
          )}
          {items.map((item, i) => {
            const Icon = item.icon;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={i === active}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => {
                    if (item.kind === 'nav') navigate(item.path);
                    else item.run();
                    onClose();
                  }}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-start transition-colors',
                    i === active ? 'bg-ink-100 text-ink-950' : 'text-ink-800 hover:bg-ink-100/70',
                  )}
                >
                  <span className={cn('grid size-8 shrink-0 place-items-center rounded-lg', i === active ? 'bg-surface text-brand-600 shadow-[var(--shadow-xs)]' : 'bg-paper text-ink-500')}>
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium">{item.label}</span>
                    <span className="block truncate text-[11.5px] text-ink-500">{item.hint}</span>
                  </span>
                  {i === active && <CornerDownLeft className="size-3.5 text-ink-400" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-[11.5px] text-ink-400">
          <span>{t('common.jumpTo')}</span>
          <span className="num">{t('common.shortcutSearch')}</span>
        </div>
      </div>
    </div>
  );
}
