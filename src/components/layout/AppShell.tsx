import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ChevronLeft, ChevronsUpDown, KeyRound, Languages, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, X,
} from 'lucide-react';
import { NAV, ALL_NAV_ITEMS, canSeeNav } from '@/app/navigation';
import { can } from '@/domain/rbac';
import { useCurrentUser, usePermissions, useSession } from '@/features/auth/sessionStore';
import { setLanguage } from '@/i18n';
import { api } from '@/api';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { Logo, LogoMark } from '@/components/ui/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { GUTTER } from '@/components/ui/Section';
import { env } from '@/config/env';
import { NotificationsBell } from '@/features/notifications/NotificationsBell';
import { useNavCounters } from '@/features/notifications/useNavCounters';
import { ChangePasswordDialog } from '@/features/auth/ChangePasswordDialog';
import { CommandPalette } from './CommandPalette';

const COLLAPSE_KEY = 'inside.sidebar';

function initialCollapsed() {
  try { return localStorage.getItem(COLLAPSE_KEY) === '1'; } catch { return false; }
}

export function AppShell() {
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [command, setCommand] = useState(false);

  useEffect(() => { setDrawer(false); }, [pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommand((v) => !v);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((v) => {
      const next = !v;
      try { localStorage.setItem(COLLAPSE_KEY, next ? '1' : '0'); } catch { /* storage unavailable */ }
      return next;
    });
  };

  const section = ALL_NAV_ITEMS.find((i) => pathname === i.path || pathname.startsWith(`${i.path}/`));

  return (
    <div className="flex h-dvh overflow-hidden bg-paper">
      <aside className={cn('hidden h-full shrink-0 bg-night-900 shadow-[var(--shadow-sidebar)] transition-[width] duration-200 lg:flex', collapsed ? 'w-[76px]' : 'w-[260px]')}>
        <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
      </aside>

      <div className={cn('fixed inset-0 z-40 lg:hidden', drawer ? 'pointer-events-auto' : 'pointer-events-none')} inert={!drawer}>
        <div onClick={() => setDrawer(false)}
          className={cn('absolute inset-0 bg-[var(--color-backdrop)] backdrop-blur-[3px] transition-opacity duration-200', drawer ? 'opacity-100' : 'opacity-0')} />
        <aside className={cn(
          'absolute inset-y-0 start-0 flex w-[min(300px,88vw)] bg-night-900 shadow-[var(--shadow-pop)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]',
          drawer ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full',
        )}>
          <Sidebar onClose={() => setDrawer(false)} />
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          onMenu={() => setDrawer(true)}
          onSearch={() => setCommand(true)}
          sectionKey={section?.key}
          groupKey={NAV.find((g) => g.items.includes(section!))?.key}
        />
        <main className="min-h-0 flex-1 overflow-y-auto bg-paper">
          <div key={section?.key ?? pathname} className="flex min-h-full animate-fade-in flex-col">
            <Outlet />
          </div>
        </main>
      </div>
      <CommandPalette open={command} onClose={() => setCommand(false)} />
    </div>
  );
}

function Sidebar({ onClose, collapsed, onToggle }: { onClose?: () => void; collapsed?: boolean; onToggle?: () => void }) {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const capabilities = useSession((s) => s.capabilities);
  const counters = useNavCounters();

  const reviewCounts = useQuery({
    queryKey: ['review', 'counts'],
    queryFn: api.review.summary,
    enabled: can(permissions, 'listings.review'),
    refetchInterval: 30_000,
  });
  const pendingReview = reviewCounts.data ? Object.values(reviewCounts.data).reduce((a, b) => a + (b ?? 0), 0) : undefined;

  return (
    <div className="flex min-h-0 w-full flex-col">
      <div className={cn('flex h-14 shrink-0 items-center border-b border-white/[0.06]', collapsed ? 'justify-center px-2' : 'gap-3 px-4')}>
        <div className={cn('min-w-0', collapsed ? '' : 'flex-1')} dir="ltr">
          {collapsed ? <LogoMark className="size-8 text-white" /> : <Logo inverse />}
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        )}
        {onToggle && !collapsed && (
          <button type="button" onClick={onToggle} aria-label={t('common.collapseSidebar')} title={t('common.collapseSidebar')}
            className="rounded-lg p-1.5 text-white/45 hover:bg-white/10 hover:text-white">
            <PanelLeftClose className="size-4 rtl:-scale-x-100" />
          </button>
        )}
      </div>

      {onToggle && collapsed && (
        <div className="flex justify-center px-2 pt-3">
          <button type="button" onClick={onToggle} aria-label={t('common.expandSidebar')} title={t('common.expandSidebar')}
            className="rounded-lg p-1.5 text-white/45 hover:bg-white/10 hover:text-white">
            <PanelLeftOpen className="size-4 rtl:-scale-x-100" />
          </button>
        </div>
      )}

      <nav className={cn('flex-1 overflow-y-auto pb-4', collapsed ? 'space-y-4 px-2 pt-3' : 'space-y-6 px-3 pt-5')} aria-label="Main">
        {NAV.map((group) => {
          const items = group.items.filter((it) => canSeeNav(it, capabilities, permissions));
          if (!items.length) return null;
          return (
            <div key={group.key}>
              {!collapsed && (
                <div className="px-3 pb-2 text-[11px] font-medium text-white/35">{t(`nav.groups.${group.key}`)}</div>
              )}
              <ul className="space-y-0.5">
                {items.map((it) => (
                  <li key={it.key}>
                    <NavLink
                      to={it.path}
                      title={collapsed ? t(`nav.${it.key}`) : undefined}
                      className={({ isActive }) => cn(
                        'group relative flex h-9 items-center rounded-lg text-[13.5px] transition-colors duration-150',
                        collapsed ? 'justify-center px-0' : 'gap-3 px-2.5',
                        isActive
                          ? 'bg-white/[0.09] font-medium text-white'
                          : 'text-white/70 hover:bg-white/[0.05] hover:text-white',
                      )}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span aria-hidden className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-brand-500" />}
                          <span className={cn(
                            'grid size-7 shrink-0 place-items-center rounded-md transition-colors',
                            isActive ? 'bg-brand-500/15 text-brand-500' : 'text-white/45 group-hover:text-white/85',
                          )}>
                            <it.icon className="size-[16px]" aria-hidden />
                          </span>
                          {!collapsed && <span className="flex-1 truncate">{t(`nav.${it.key}`)}</span>}
                          {!collapsed && <NavBadge count={it.key === 'review' ? pendingReview : counters[it.key]} phase={it.phase} />}
                          {collapsed && (it.key === 'review' ? pendingReview : counters[it.key]) ? (
                            <span className="absolute end-1.5 top-1.5 size-1.5 rounded-full bg-brand-500" />
                          ) : null}
                        </>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className={cn('border-t border-white/[0.08]', collapsed ? 'p-2' : 'p-3')}>
        <UserMenu collapsed={collapsed} />
      </div>
    </div>
  );
}

function NavBadge({ count, phase }: { count?: number; phase: string }) {
  if (count) return <span className="num min-w-5 rounded-full bg-brand-500 px-1.5 text-center text-[11px] font-semibold leading-5 text-white">{count > 99 ? '99+' : count}</span>;
  if (phase !== 'D1') return <span className="rounded-[5px] border border-white/15 px-1 text-[10px] font-medium leading-4 text-white/45">{phase}</span>;
  return null;
}

function UserMenu({ collapsed }: { collapsed?: boolean }) {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const clear = useSession((s) => s.clear);
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  async function logout() {
    setLeaving(true);
    await api.auth.logout().catch(() => undefined);
    clear();
    navigate('/login', { replace: true });
  }

  if (!user) return null;
  const role = user.roles[0];

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        title={collapsed ? user.full_name : undefined}
        className={cn('flex w-full items-center rounded-lg text-start transition-colors hover:bg-white/[0.06]', collapsed ? 'justify-center px-0 py-1.5' : 'gap-3 px-2 py-2', open && 'bg-white/[0.06]')}>
        <Avatar name={user.full_name} />
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[13.5px] font-medium text-white">{user.full_name}</div>
              {role && <div className="truncate text-xs text-white/50">{t(`roles.${role}`, { defaultValue: role })}</div>}
            </div>
            <ChevronsUpDown className="size-4 shrink-0 text-white/40" aria-hidden />
          </>
        )}
      </button>

      {open && (
        <div role="menu" className={cn('absolute bottom-full z-20 mb-2 animate-pop-in overflow-hidden rounded-xl border border-line bg-raised p-1 shadow-[var(--shadow-pop)]', collapsed ? 'start-0 w-56' : 'inset-x-0')}>
          <div className="px-3 py-2.5">
            <div className="text-[11px] font-medium text-ink-400">{t('common.account')}</div>
            <div className="mt-0.5 truncate text-[13px] text-ink-700"><bdi>{user.email ?? user.username}</bdi></div>
          </div>
          <div className="my-1 h-px bg-line" />
          <button type="button" role="menuitem" onClick={() => { setOpen(false); setChangingPassword(true); }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-ink-800 transition-colors hover:bg-ink-100">
            <KeyRound className="size-4" aria-hidden />{t('account.changePassword')}
          </button>
          <button type="button" role="menuitem" onClick={logout} disabled={leaving}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-red-700 transition-colors hover:bg-red-100/60 disabled:opacity-60">
            <LogOut className="size-4 rtl:-scale-x-100" aria-hidden />{t('common.logout')}
          </button>
        </div>
      )}
      <ChangePasswordDialog open={changingPassword} onClose={() => setChangingPassword(false)} />
    </div>
  );
}

function Topbar({ onMenu, onSearch, sectionKey, groupKey }: { onMenu: () => void; onSearch: () => void; sectionKey?: string; groupKey?: string }) {
  const { t, i18n } = useTranslation();
  const { theme, toggle } = useTheme();

  return (
    <header className="z-30 shrink-0 border-b border-line bg-surface/90 backdrop-blur-md">
      <div className={cn('flex h-14 w-full items-center gap-3', GUTTER)}>
        <button type="button" onClick={onMenu} aria-label={t('common.menu')}
          className="-ms-1.5 rounded-lg p-1.5 text-ink-700 hover:bg-ink-100 lg:hidden">
          <Menu className="size-5" />
        </button>
        <div className="flex items-center gap-2 lg:hidden"><LogoMark className="size-7 rounded-lg" /></div>

        {sectionKey && (
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
            {groupKey && (
              <>
                <span className="hidden truncate text-ink-500 sm:inline">{t(`nav.groups.${groupKey}`)}</span>
                <ChevronLeft className="hidden size-3.5 shrink-0 text-ink-300 ltr:rotate-180 sm:block" aria-hidden />
              </>
            )}
            <span className="truncate font-medium text-ink-950">{t(`nav.${sectionKey}`)}</span>
          </nav>
        )}

        <button type="button" onClick={onSearch}
          className="ms-auto hidden h-9 min-w-[220px] items-center gap-2 rounded-lg border border-line bg-paper px-3 text-[13px] text-ink-500 transition-colors hover:border-line-strong hover:text-ink-800 md:flex">
          <Search className="size-3.5" aria-hidden />
          <span className="flex-1 text-start">{t('common.searchNav')}</span>
          <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 text-[10.5px] font-medium text-ink-400">{t('common.shortcutSearch')}</kbd>
        </button>

        <div className="ms-auto flex items-center gap-1 md:ms-0">
          <button type="button" onClick={onSearch} aria-label={t('common.searchNav')}
            className="grid size-8 place-items-center rounded-lg text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-950 md:hidden">
            <Search className="size-4" />
          </button>
          <NotificationsBell />
          {env.apiMode === 'mock' && (
            <span className="me-2 hidden h-6 items-center gap-1.5 rounded-full border border-line bg-paper px-2.5 text-[11.5px] font-medium text-ink-500 sm:inline-flex">
              <span aria-hidden className="size-1.5 rounded-full bg-amber-500" />{t('common.demoData')}
            </span>
          )}
          <button type="button" onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
            className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-950">
            <Languages className="size-4" aria-hidden />
            <span className="hidden sm:inline">{t('common.language')}</span>
          </button>
          <button type="button" onClick={toggle} aria-label={t('common.toggleTheme')} title={theme === 'dark' ? t('common.lightMode') : t('common.darkMode')}
            className="grid size-8 place-items-center rounded-lg text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-950">
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
