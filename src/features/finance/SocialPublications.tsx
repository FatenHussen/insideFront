import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CalendarClock, ExternalLink, Megaphone, Send } from 'lucide-react';
import { api } from '@/api';
import { SOCIAL_STATUSES, type SocialPublication } from '@/api/modules/social';
import { useStaffDirectory } from '@/features/lookups';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { errorFor, FormError, TextArea, TextInput } from '@/components/ui/Form';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { FinanceTabs } from './shared';

const TONES: Record<string, Tone> = { new: 'amber', scheduled: 'sky', published: 'green', cancelled: 'neutral' };
const OPEN = ['new', 'scheduled'];

/** `datetime-local` value (local time, minutes) for an ISO instant. */
function toLocalInput(iso: Date | string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** §29: the support team's queue of office requests to publish a listing on INSIDE's accounts. */
export function SocialPublications() {
  const { t, i18n } = useTranslation();
  const staff = useStaffDirectory();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('new');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [scheduling, setScheduling] = useState<SocialPublication | null>(null);
  const [publishing, setPublishing] = useState<SocialPublication | null>(null);
  const q = useQuery({
    queryKey: ['social-publications', { page, status, from, to }],
    queryFn: () => api.social.list({ page, status: status || undefined, from: from || undefined, to: to || undefined }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_SOCIAL_PUBLICATION" />;

  const listingTitle = (r: SocialPublication) => {
    const l = r.listing;
    if (!l) return null;
    return (i18n.language === 'en' ? l.title_en || l.title_ar : l.title_ar || l.title_en) ?? null;
  };

  return (
    <>
      <PageHeader icon={Megaphone} title={t('social.tabs.list')} subtitle={t('social.subtitle')} tabs={<FinanceTabs />} />
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={SOCIAL_STATUSES.map((s) => ({ value: s, label: t(`social.status.${s}`) }))} />
        <input type="date" aria-label={t('ui.from')} title={t('ui.from')} className={cn(inputClass, 'h-9 w-auto py-0')} value={from} max={to || undefined}
          onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        <input type="date" aria-label={t('ui.to')} title={t('ui.to')} className={cn(inputClass, 'h-9 w-auto py-0')} value={to} min={from || undefined}
          onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('social.empty')}
        columns={[
          { key: 'ref', header: t('social.cols.reference'), cell: (r) => <bdi className="num font-medium">{r.reference}</bdi> },
          {
            key: 'listing', header: t('social.cols.listing'), cell: (r) => (
              <div className="min-w-0 max-w-72">
                <div className="truncate">{listingTitle(r) ?? '—'}</div>
                {r.listing?.reference && <div className="num text-xs text-ink-500">{r.listing.reference}</div>}
              </div>
            ),
          },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge tone={TONES[r.status] ?? 'neutral'} dot>{t(`social.status.${r.status}`, { defaultValue: r.status })}</Badge> },
          {
            key: 'when', header: t('social.cols.when'), cell: (r) => (
              <div className="min-w-0">
                {r.published_at ? fmtDateTime(r.published_at) : r.scheduled_for ? fmtDateTime(r.scheduled_for) : '—'}
                {r.staff_note && <div className="max-w-56 truncate text-xs text-ink-500" title={r.staff_note}>{r.staff_note}</div>}
              </div>
            ),
          },
          {
            key: 'post', header: t('social.postUrl'), className: 'hidden lg:table-cell', cell: (r) => r.post_url ? (
              <a href={r.post_url} target="_blank" rel="noreferrer noopener" dir="ltr" className="inline-flex items-center gap-1 text-brand-700 hover:underline">
                <ExternalLink className="size-3.5" />{t('social.openPost')}
              </a>
            ) : '—',
          },
          { key: 'by', header: t('social.cols.handledBy'), className: 'hidden md:table-cell', cell: (r) => staff.name(r.handled_by) ?? '—' },
          { key: 'at', header: t('ui.createdAt'), className: 'hidden xl:table-cell', cell: (r) => fmtDateTime(r.created_at) },
          {
            key: 'act', header: t('ui.actions'), cell: (r) => OPEN.includes(r.status) ? (
              <div className="flex gap-1.5">
                <Button size="sm" onClick={() => setScheduling(r)}><CalendarClock />{r.status === 'scheduled' ? t('social.reschedule') : t('social.schedule')}</Button>
                <Button size="sm" variant="primary" onClick={() => setPublishing(r)}><Send />{t('social.publish')}</Button>
              </div>
            ) : '—',
          },
        ]} />
      <ScheduleDialog item={scheduling} onClose={() => setScheduling(null)} />
      <PublishDialog item={publishing} onClose={() => setPublishing(null)} />
    </>
  );
}

/** §29.2: a future time and an internal note (each scheduling replaces the note). */
function ScheduleDialog({ item, onClose }: { item: SocialPublication | null; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [when, setWhen] = useState('');
  const [note, setNote] = useState('');
  const schedule = useMutation({
    mutationFn: () => api.social.schedule(item!.id, new Date(when).toISOString(), note.trim() || null),
    onSuccess: () => { onClose(); void qc.invalidateQueries({ queryKey: ['social-publications'] }); },
  });
  useEffect(() => {
    if (!item) return;
    schedule.reset();
    setWhen(item.scheduled_for && new Date(item.scheduled_for) > new Date() ? toLocalInput(item.scheduled_for) : '');
    setNote(item.staff_note ?? '');
  }, [item]);
  const valid = when !== '' && new Date(when) > new Date();

  return (
    <Dialog open={!!item} onClose={onClose} title={t('social.scheduleTitle', { reference: item?.reference ?? '' })} description={t('social.scheduleHint')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={schedule.isPending} disabled={!valid} onClick={() => schedule.mutate()}>{t('social.schedule')}</Button>
      </>
    }>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) schedule.mutate(); }}>
        <Field label={t('social.scheduledFor')} error={errorFor(schedule.error, 'scheduled_for') ?? (when && !valid ? t('social.mustBeFuture') : undefined)}>
          <TextInput type="datetime-local" required min={toLocalInput(new Date())} value={when} onChange={(e) => setWhen(e.target.value)} />
        </Field>
        <Field label={t('common.note')} hint={t('social.noteHint')} error={errorFor(schedule.error, 'note')}>
          <TextArea maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <FormError error={schedule.error} except={['scheduled_for', 'note']} />
      </form>
    </Dialog>
  );
}

/** §29.3: the https link of the published post; the office is notified and it cannot be undone. */
function PublishDialog({ item, onClose }: { item: SocialPublication | null; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [url, setUrl] = useState('');
  const publish = useMutation({
    mutationFn: () => api.social.publish(item!.id, url.trim()),
    onSuccess: () => { onClose(); void qc.invalidateQueries({ queryKey: ['social-publications'] }); },
  });
  useEffect(() => {
    if (!item) return;
    publish.reset();
    setUrl(item.post_url ?? '');
  }, [item]);
  const trimmed = url.trim();
  const valid = /^https:\/\/\S+\.\S+/i.test(trimmed) && trimmed.length <= 500;

  return (
    <Dialog open={!!item} onClose={onClose} title={t('social.publishTitle', { reference: item?.reference ?? '' })} description={t('social.publishHint')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={publish.isPending} disabled={!valid} onClick={() => publish.mutate()}><Send />{t('social.publish')}</Button>
      </>
    }>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) publish.mutate(); }}>
        <Field label={t('social.postUrl')} hint={t('social.postUrlHint')}
          error={errorFor(publish.error, 'post_url') ?? (trimmed && !valid ? t('social.urlInvalid') : undefined)}>
          <TextInput type="url" dir="ltr" required maxLength={500} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
        </Field>
        <FormError error={publish.error} except={['post_url']} />
      </form>
    </Dialog>
  );
}
