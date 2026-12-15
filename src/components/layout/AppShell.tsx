import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronsUpDown, Languages, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import { NAV, ALL_NAV_ITEMS } from '@/app/navigation';
import { can, canAny } from '@/domain/rbac';
import { useCurrentUser, usePermissions, useSession } from '@/features/auth/sessionStore';
import { setLanguage } from '@/i18n';
import { api } from '@/api';
import { cn } from '@/lib/cn';
import { useTheme } from '@/lib/theme';
import { Logo, LogoMark } from '@/components/ui/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { GUTTER } from '@/components/ui/Section';
import { env } from '@/config/env';

export function AppShell() {
  const { pathname } = useLocation();
  const [drawer, setDrawer] = useState(false);

  // Close the mobile drawer whenever the route changes.
  useEffect(() => { setDrawer(false); }, [pathname]);

  const section = ALL_NAV_ITEMS.find((i) => pathname === i.path || pathname.startsWith(`${i.path}/`));

  return (
    <div className="flex h-dvh overflow-hidden bg-surface">
      {/* Desktop sidebar */}
      <aside className="hidden h-full w-[248px] shrink-0 bg-night-900 lg:flex">
        <Sidebar />
      </aside>

      {/* Mobile drawer */}
      <div className={cn('fixed inset-0 z-40 lg:hidden', drawer ? 'pointer-events-auto' : 'pointer-events-none')} inert={!drawer}>
        <div onClick={() => setDrawer(false)}
          className={cn('absolute inset-0 bg-[var(--color-backdrop)] backdrop-blur-[2px] transition-opacity duration-200', drawer ? 'opacity-100' : 'opacity-0')} />
        <aside className={cn(
          'absolute inset-y-0 start-0 flex w-[min(288px,86vw)] bg-night-900 shadow-[var(--shadow-pop)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.7,0.2,1)]',
          drawer ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full',
        )}>
          <Sidebar onClose={() => setDrawer(false)} />
        </aside>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setDrawer(true)} sectionKey={section?.key} groupKey={NAV.find((g) => g.items.includes(section!))?.key} />
        {/* The only page-level scroll container: pages run edge to edge inside it. */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div key={section?.key ?? pathname} className="flex min-h-full animate-fade-in flex-col">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}

function Sidebar({ onClose }: { onClose?: () => void }) {
  const { t } = useTranslation();
  const permissions = usePermissions();

  // Sidebar counter for "عناصر بانتظار المراجعة" (§3.10, in-panel notification): GET /reviews/summary.
  const reviewCounts = useQuery({
    queryKey: ['review', 'counts'],
    queryFn: api.review.summary,
    enabled: can(permissions, 'listings.review'),
    refetchInterval: 30_000,
  });
  const pendingReview = reviewCounts.data ? Object.values(reviewCounts.data).reduce((a, b) => a + (b ?? 0), 0) : undefined;

  return (
    <div className="flex min-h-0 w-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-3 border-b border-white/[0.06] px-5">
        <div className="min-w-0 flex-1" dir="ltr">
          <Logo inverse />
        </div>
        {onClose && (
          <button type="button" onClick={onClose} aria-label={t('common.close')} className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4 pt-5" aria-label="Main">
        {NAV.map((group) => {
          const items = group.items.filter((it) => canAny(permissions, it.any));
          if (!items.length) return null;
          return (
            <div key={group.key}>
              <div className="px-3 pb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-white/35">{t(`nav.groups.${group.key}`)}</div>
              <ul className="space-y-px">
                {items.map((it) => (
                  <li key={it.key}>
                    <NavLink
                      to={it.path}
                      className={({ isActive }) => cn(
                        'group relative flex h-9 items-center gap-3 rounded-lg px-3 text-[13.5px] transition-colors duration-150',
                        isActive
                          ? 'bg-white/[0.07] font-medium text-white'
                          : 'text-white/70 hover:bg-white/[0.04] hover:text-white',
                      )}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && <span aria-hidden className="absolute inset-y-2 start-0 w-[3px] rounded-full bg-brand-500" />}
                          <it.icon className={cn('size-[17px] shrink-0 transition-colors', isActive ? 'text-brand-500' : 'text-white/40 group-hover:text-white/80')} aria-hidden />
                          <span className={cn('flex-1 truncate', !it.ready && !isActive && 'text-white/45')}>{t(`nav.${it.key}`)}</span>
                          {it.key === 'review' && pendingReview ? (
                            <span className="num min-w-5 rounded-full bg-brand-500 px-1.5 text-center text-[11px] font-semibold leading-5 text-white">{pendingReview}</span>
                          ) : it.phase !== 'D1' ? (
                            <span className="rounded-[5px] border border-white/15 px-1 text-[10px] font-medium leading-4 text-white/45">{it.phase}</span>
                          ) : !it.ready ? (
                            <span aria-hidden className="size-1.5 rounded-full bg-white/20" />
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

      <div className="border-t border-white/[0.08] p-3">
        <UserMenu />
      </div>
    </div>
  );
}

function UserMenu() {
  const { t } = useTranslation();
  const user = useCurrentUser();
  const clear = useSession((s) => s.clear);
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  /** POST /auth/logout revokes the token server-side; the local session is cleared either way. */
  async function logout() {
    setLeaving(true);
    await api.auth.logout().catch(() => undefined);
    clear();
    navigate('/login', { replace: true });
  }

  // Signed out mid-render (logout, or a 401 elsewhere): the route guard is about to redirect.
  if (!user) return null;
  const role = user.roles[0];

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu"
        className={cn('flex w-full items-center gap-3 rounded-lg px-2 py-2 text-start transition-colors hover:bg-white/[0.06]', open && 'bg-white/[0.06]')}>
        <Avatar name={user.full_name} />
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[13.5px] font-medium text-white">{user.full_name}</div>
          {role && <div className="truncate text-xs text-white/50">{t(`roles.${role}`, { defaultValue: role })}</div>}
        </div>
        <ChevronsUpDown className="size-4 shrink-0 text-white/40" aria-hidden />
      </button>

      {open && (
        <div role="menu" className="absolute inset-x-0 bottom-full z-20 mb-2 animate-pop-in overflow-hidden rounded-xl border border-line bg-raised p-1 shadow-[var(--shadow-pop)]">
          <div className="px-3 py-2.5">
            <div className="text-[11px] font-medium uppercase tracking-[0.08em] text-ink-400">{t('common.account')}</div>
            <div className="mt-0.5 truncate text-[13px] text-ink-700"><bdi>{user.email ?? user.username}</bdi></div>
          </div>
          <div className="my-1 h-px bg-line" />
          <button type="button" role="menuitem" onClick={logout} disabled={leaving}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13.5px] text-red-700 transition-colors hover:bg-red-100/60 disabled:opacity-60">
            <LogOut className="size-4 rtl:-scale-x-100" aria-hidden />{t('common.logout')}
          </button>
        </div>
      )}
    </div>
  );
}

function Topbar({ onMenu, sectionKey, groupKey }: { onMenu: () => void; sectionKey?: string; groupKey?: string }) {
  const { t, i18n } = useTranslation();
  const { theme, toggle } = useTheme();

  return (
    <header className="z-30 shrink-0 border-b border-line bg-surface">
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

        <div className="ms-auto flex items-center gap-1">
          {env.apiMode === 'mock' && (
            <span className="me-2 hidden h-6 items-center gap-1.5 rounded-full border border-line px-2.5 text-[11.5px] font-medium text-ink-500 sm:inline-flex">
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
