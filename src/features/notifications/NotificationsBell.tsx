import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Bell } from 'lucide-react';
import { api } from '@/api';
import { errorMessage } from '@/api/errors';
import type { InboxNotification, NotificationList } from '@/api/modules/notifications';
import { fmtRelative } from '@/lib/format';
import { cn } from '@/lib/cn';

const INBOX_KEY = ['notifications', 'inbox'] as const;

const hrefOf = (n: InboxNotification): string | null => {
  const d = n.data;
  if (typeof d.inquiry_id === 'string') return `/inquiries/${d.inquiry_id}`;
  if (typeof d.request_id === 'string') return `/requests/all/${d.request_id}`;
  if (typeof d.service_request_id === 'string') return `/services/${d.service_request_id}`;
  return null;
};

/** Header bell: GET /notifications, mark read, and navigate from `data` (§26). */
export function NotificationsBell() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: INBOX_KEY,
    queryFn: () => api.notifications.list({ per_page: 20 }),
    refetchInterval: 30_000,
  });
  const read = useMutation({
    mutationFn: (id: string) => api.notifications.markRead(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['notifications'] }); },
  });
  const readAll = useMutation({
    mutationFn: () => api.notifications.markAllRead(),
    // Show the result at once: the request plus the refetch can take several seconds.
    onMutate: async () => {
      await qc.cancelQueries({ queryKey: INBOX_KEY });
      const previous = qc.getQueryData<NotificationList>(INBOX_KEY);
      const readAt = new Date().toISOString();
      qc.setQueryData<NotificationList>(INBOX_KEY, (list) => list && {
        ...list, unread_count: 0, data: list.data.map((n) => (n.read_at ? n : { ...n, read_at: readAt })),
      });
      return { previous };
    },
    onError: (_error, _vars, context) => { if (context?.previous) qc.setQueryData(INBOX_KEY, context.previous); },
    onSettled: () => { void qc.invalidateQueries({ queryKey: ['notifications'] }); },
  });

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  const unread = q.data?.unread_count ?? 0;
  const lang = i18n.language === 'en' ? 'en' : 'ar';

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label={t('notifications.title')}
        className="relative grid size-8 place-items-center rounded-lg text-ink-700 hover:bg-ink-100 hover:text-ink-950">
        <Bell className="size-4" />
        {unread > 0 && <span key={unread} className="num absolute -end-0.5 -top-0.5 animate-badge min-w-4 rounded-full bg-brand-500 px-1 text-center text-[10px] font-semibold leading-4 text-night-950">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        <div className="absolute end-0 z-30 mt-2 origin-top animate-pop-in w-[min(360px,calc(100vw-24px))] overflow-hidden rounded-xl border border-line bg-raised shadow-[var(--shadow-pop)]">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <span className="text-[13px] font-medium text-ink-950">{t('notifications.title')}</span>
            <button type="button" className="text-xs text-brand-700 hover:underline disabled:cursor-default disabled:text-ink-400 disabled:no-underline"
              onClick={() => readAll.mutate()} disabled={!unread || readAll.isPending}>{t('notifications.markAll')}</button>
          </div>
          {readAll.isError && <p role="alert" className="border-b border-line px-3 py-2 text-xs text-red-700">{errorMessage(readAll.error)}</p>}
          <ul className="max-h-80 overflow-y-auto">
            {(q.data?.data ?? []).length === 0 && <li className="px-3 py-8 text-center text-[13px] text-ink-500">{t('notifications.empty')}</li>}
            {(q.data?.data ?? []).map((n) => (
              <li key={n.id}>
                <button type="button" className={cn('block w-full px-3 py-2.5 text-start hover:bg-ink-100/60', !n.read_at && 'bg-brand-50/40')}
                  onClick={() => {
                    if (!n.read_at) read.mutate(n.id);
                    const to = hrefOf(n);
                    setOpen(false);
                    if (to) navigate(to);
                  }}>
                  <div className="text-[13px] font-medium text-ink-950">{n.title[lang]}</div>
                  <div className="mt-0.5 text-xs text-ink-500">{n.body[lang]}</div>
                  <div className="mt-1 text-[11px] text-ink-400">{fmtRelative(n.created_at)}</div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
