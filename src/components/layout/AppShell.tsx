import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ChevronsUpDown, KeyRound, Languages, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, X,
} from 'lucide-react';
import { NAV, ALL_NAV_ITEMS, canSeeNav } from '@/app/navigation';
import { can } from '@/domain/rbac';
import { useCurrentUser, usePermissions, useSession } from '@/features/auth/sessionStore';
import { setLanguage } from '@/i18n';
import { api } from '@/api';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { useGlide } from '@/lib/useGlide';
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
    <div className="flex h-dvh overflow-hidden bg-ground">
      <aside className={cn('hidden h-full shrink-0 transition-[width] duration-300 ease-glide lg:flex', collapsed ? 'w-[72px]' : 'w-[248px]')}>
        <Sidebar collapsed={collapsed} />
      </aside>

      <div className={cn('fixed inset-0 z-40 lg:hidden', drawer ? 'pointer-events-auto' : 'pointer-events-none')} inert={!drawer}>
        <div onClick={() => setDrawer(false)}
          className={cn('absolute inset-0 bg-[var(--color-backdrop)] backdrop-blur-[3px] transition-opacity duration-200', drawer ? 'opacity-100' : 'opacity-0')} />
        <aside className={cn(
          'absolute inset-y-0 start-0 flex w-[min(300px,88vw)] bg-ground shadow-[var(--shadow-pop)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]',
          drawer ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full',
        )}>
          <Sidebar onClose={() => setDrawer(false)} />
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-surface lg:my-2 lg:me-2 lg:rounded-2xl lg:rounded-ss-[40px] lg:shadow-[var(--shadow-card)]">
        <Topbar
          onMenu={() => setDrawer(true)}
          onSearch={() => setCommand(true)}
          sectionKey={section?.key}
          collapsed={collapsed}
          onToggleSidebar={toggleCollapsed}
        />
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div key={section?.key ?? pathname} className="flex min-h-full animate-fade-in flex-col">
            <Outlet />
          </div>
        </main>
      </div>
      <CommandPalette open={command} onClose={() => setCommand(false)} />
    </div>
  );
}

function Sidebar({ onClose, collapsed }: { onClose?: () => void; collapsed?: boolean }) {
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

  useLocation(); // re-measure the highlight on navigation
  // The drawer and the desktop sidebar measure differently, so each keeps its own highlight.
  const glide = useGlide<HTMLElement>(onClose ? undefined : 'sidebar');
  const fade = cn('transition-opacity duration-200', collapsed && 'opacity-0');

  return (
    <div className="flex min-h-0 w-full flex-col overflow-hidden">
      <div className="flex h-[72px] shrink-0 items-center gap-3 px-[22px]">
        <Link to="/" aria-label={t('app.panel')} dir="ltr" className="flex min-w-0 flex-1 items-center rtl:justify-end">
          {collapsed ? <LogoMark className="size-7 animate-fade-in" /> : <Logo className="animate-fade-in" />}
        </Link>
        {onClose && (
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="rounded-lg p-1.5 text-ink-600 hover:bg-ink-200/70 hover:text-ink-950">
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Icons keep one fixed position; collapsing only narrows the column and fades the text. */}
      <nav ref={glide.ref} className="relative flex-1 space-y-3 overflow-y-auto overflow-x-hidden px-3 pb-4 [scrollbar-width:none]" aria-label="Main">
        <span aria-hidden style={glide.style}
          className="absolute left-0 top-0 rounded-[10px] bg-surface shadow-[var(--shadow-card)] transition-[transform,width,opacity] duration-300 ease-glide dark:bg-ink-100" />
        {NAV.map((group) => {
          const items = group.items.filter((it) => canSeeNav(it, capabilities, permissions));
          if (!items.length) return null;
          return (
            <div key={group.key}>
              <div className="relative flex h-8 items-center px-[15px] text-xs text-ink-500">
                <span className={cn('whitespace-nowrap', fade)}>{t(`nav.groups.${group.key}`)}</span>
                <span aria-hidden className={cn('absolute inset-x-3 top-1/2 h-px bg-line-strong transition-opacity duration-200', !collapsed && 'opacity-0')} />
              </div>
              <ul className="space-y-0.5">
                {items.map((it) => {
                  const count = it.key === 'review' ? pendingReview : counters[it.key];
                  return (
                    <li key={it.key}>
                      <NavLink
                        to={it.path}
                        title={collapsed ? t(`nav.${it.key}`) : undefined}
                        className={({ isActive }) => cn(
                          'group relative flex h-10 items-center gap-3 rounded-[10px] px-[15px] text-[13.5px] transition-colors duration-150',
                          isActive ? 'font-semibold text-ink-950' : 'text-ink-700 hover:bg-ink-200/50 hover:text-ink-950',
                        )}
                      >
                        {({ isActive }) => (
                          <>
                            <it.icon aria-hidden className={cn('size-[18px] shrink-0 transition-[color,scale] duration-200 group-hover:scale-110', isActive ? 'text-brand-600' : 'text-ink-500 group-hover:text-ink-800')} />
                            <span className={cn('flex-1 truncate', fade)}>{t(`nav.${it.key}`)}</span>
                            <span className={cn('flex', fade)}><NavBadge count={count} phase={it.phase} active={isActive} /></span>
                            {collapsed && count ? <span aria-hidden className="absolute start-[29px] top-2 size-2 animate-badge rounded-full border-2 border-ground bg-brand-500 box-content" /> : null}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className={cn('border-t border-line-strong/60', collapsed ? 'p-2' : 'p-3')}>
        <UserMenu collapsed={collapsed} />
      </div>
    </div>
  );
}

function NavBadge({ count, phase, active }: { count?: number; phase: string; active?: boolean }) {
  if (count) {
    return (
      <span key={count} className={cn(
        'num min-w-6 animate-badge rounded-[7px] px-1.5 text-center text-xs font-semibold leading-5 transition-colors',
        active ? 'bg-brand-100 text-brand-700' : 'bg-ink-200/70 text-ink-700',
      )}>{count > 99 ? '99+' : count}</span>
    );
  }
  if (phase !== 'D1') return <span className="rounded-[5px] border border-line-strong px-1 text-[10px] font-medium leading-4 text-ink-500">{phase}</span>;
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
        className={cn('flex w-full items-center rounded-xl text-start transition-colors hover:bg-ink-200/60', collapsed ? 'justify-center px-0 py-1.5' : 'gap-3 px-2 py-2', open && 'bg-ink-200/60')}>
        <Avatar name={user.full_name} />
        {!collapsed && (
          <>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[13.5px] font-medium text-ink-950">{user.full_name}</div>
              {role && <div className="truncate text-xs text-ink-500">{t(`roles.${role}`, { defaultValue: role })}</div>}
            </div>
            <ChevronsUpDown className="size-4 shrink-0 text-ink-400" aria-hidden />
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

function Topbar({ onMenu, onSearch, sectionKey, collapsed, onToggleSidebar }: {
  onMenu: () => void; onSearch: () => void; sectionKey?: string; collapsed: boolean; onToggleSidebar: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { theme, toggle } = useTheme();

  return (
    <header className="z-30 shrink-0 border-b border-line">
      <div className={cn('flex h-14 w-full items-center gap-3', GUTTER)}>
        <button type="button" onClick={onMenu} aria-label={t('common.menu')}
          className="-ms-1.5 rounded-lg p-1.5 text-ink-700 hover:bg-ink-100 lg:hidden">
          <Menu className="size-5" />
        </button>
        <div className="flex items-center gap-2 lg:hidden"><LogoMark className="size-7 rounded-lg" /></div>

        {sectionKey && <span className="truncate text-[13.5px] font-medium text-ink-950 md:hidden">{t(`nav.${sectionKey}`)}</span>}

        <button type="button" onClick={onToggleSidebar} aria-expanded={!collapsed}
          aria-label={t(collapsed ? 'common.expandSidebar' : 'common.collapseSidebar')} title={t(collapsed ? 'common.expandSidebar' : 'common.collapseSidebar')}
          className="-ms-2 hidden size-9 shrink-0 place-items-center rounded-lg text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-950 lg:grid">
          {collapsed ? <PanelLeftOpen className="size-[18px] rtl:-scale-x-100" /> : <PanelLeftClose className="size-[18px] rtl:-scale-x-100" />}
        </button>
        <button type="button" onClick={onSearch}
          className="hidden h-9 w-full max-w-[380px] items-center gap-2.5 rounded-[10px] bg-ink-100 px-3 text-[13px] text-ink-500 transition-colors hover:bg-ink-200/70 hover:text-ink-800 md:flex">
          <Search className="size-4" aria-hidden />
          <span className="flex-1 text-start">{t('common.searchNav')}</span>
          <kbd className="rounded-[5px] bg-surface px-1.5 py-0.5 font-sans text-[10.5px] font-medium text-ink-500 dark:bg-ink-200">{t('common.shortcutSearch')}</kbd>
        </button>

        <div className="ms-auto flex items-center gap-1">
          <button type="button" onClick={onSearch} aria-label={t('common.searchNav')}
            className="grid size-8 place-items-center rounded-lg text-ink-700 transition-colors hover:bg-ink-100 hover:text-ink-950 md:hidden">
            <Search className="size-4" />
          </button>
          <NotificationsBell />
          {env.apiMode === 'mock' && (
            <span className="me-2 hidden h-6 items-center gap-1.5 rounded-[7px] bg-ink-100 px-2 text-[11.5px] font-medium text-ink-500 sm:inline-flex">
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
