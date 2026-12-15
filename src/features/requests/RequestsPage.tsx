import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ArrowLeft, Building, CircleDot, Clock, History, Inbox, MessageSquare, MousePointerClick, Send, Sparkles, StickyNote, UserCheck } from 'lucide-react';
import { api, type ApiError } from '@/api';
import { can, type Permission } from '@/domain/rbac';
import { REQUEST_MACHINE, allowedActions, type RequestAction } from '@/domain/stateMachines';
import type { PropertyRequest } from '@/domain/types';
import { useCurrentUser, usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { ActionBar, Banner, FitPage, GUTTER, PaneFill, PaneToolbar, Prop, Section, SectionHeader } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { Empty, ErrorState, Loading, SkeletonList } from '@/components/ui/States';
import { MaskedPhone } from '@/components/domain/MaskedPhone';
import { RequestStateBadge } from '@/components/domain/RequestStateBadge';
import { ReasonDialog } from '@/components/domain/ReasonDialog';
import { fmtDateTime, fmtNumber, fmtRelative, fmtUsd, hoursBetween } from '@/lib/format';
import { cn } from '@/lib/cn';

type Scope = 'inbox' | 'mine' | 'active' | 'closed';

/** Offers are sent from the matches panel, not the action bar. */
const OFFER_ACTIONS: RequestAction[] = ['send_offer', 'new_offer'];
/** API permission names (DASHBOARD_API.md §5); closing a request is governed by offers.send. */
const ACTION_PERMISSION: Record<RequestAction, Permission> = {
  accept_and_assign: 'requests.accept', reject: 'requests.reject', merge: 'requests.merge',
  send_offer: 'offers.send', new_offer: 'offers.send', request_viewing: 'offers.send',
  material_edit: 'offers.send', close: 'offers.send',
};

export function RequestsPage() {
  const { scope, id } = useParams<{ scope: Scope; id?: string }>();
  const { t } = useTranslation();
  const permissions = usePermissions();
  // requests.view alone only sees requests assigned to its holder.
  const scopes: Scope[] = can(permissions, 'requests.view_all') ? ['inbox', 'active', 'closed'] : ['inbox', 'mine', 'closed'];
  if (!scope || !scopes.includes(scope)) return <Navigate to="/requests/inbox" replace />;

  return (
    <FitPage>
      <PageHeader icon={Inbox} title={t('requests.title')} subtitle={t('requests.subtitle')}
        tabs={<TabLinks items={scopes.map((s) => ({ to: `/requests/${s}`, label: t(`requests.scopes.${s}`) }))} />} />
      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] 2xl:grid-cols-[460px_minmax(0,1fr)]">
        <div className={cn('min-h-0 border-line bg-surface lg:overflow-y-auto lg:border-e', id && 'hidden lg:block')}>
          <RequestList scope={scope} selectedId={id ? Number(id) : undefined} />
        </div>
        <div className={cn('min-h-0 min-w-0 flex-col lg:flex lg:overflow-y-auto', id ? 'flex' : 'hidden')}>
          {id ? <RequestDetail key={id} id={Number(id)} scope={scope} /> : (
            <PaneFill><Empty icon={<MousePointerClick />} message={t('requests.select')} /></PaneFill>
          )}
        </div>
      </div>
    </FitPage>
  );
}

function RequestList({ scope, selectedId }: { scope: Scope; selectedId?: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const q = useQuery({ queryKey: ['requests', scope], queryFn: () => api.requests.list({ scope }) });

  return (
    <>
      <PaneToolbar>
        <span className="font-medium text-ink-700">{t(`requests.scopes.${scope}`)}</span>
        {q.data && <span className="num">{t('common.total', { n: q.data.data.length })}</span>}
      </PaneToolbar>
      {q.isPending ? <SkeletonList rows={7} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> :
        !q.data.data.length ? <Empty icon={<Inbox />} className="min-h-80" /> : (
          <ul className="divide-y divide-line border-b border-line">
            {q.data.data.map((r) => {
              const selected = selectedId === r.id;
              return (
                <li key={r.id}>
                  <button type="button" aria-current={selected} onClick={() => navigate(`/requests/${scope}/${r.id}`)}
                    className={cn('relative block w-full py-3.5 text-start transition-colors', GUTTER, selected ? 'bg-brand-50/70' : 'hover:bg-ink-100/50')}>
                    {selected && <span aria-hidden className="absolute inset-y-0 start-0 w-[3px] bg-brand-500" />}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-medium text-ink-950">{r.propertyType} — {r.neighborhoods.join('، ')}</div>
                        <div className="num mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
                          <bdi className="font-medium text-ink-700">{r.reference}</bdi>
                          <span aria-hidden className="text-ink-300">•</span><bdi>{r.seekerName}</bdi>
                          <span aria-hidden className="text-ink-300">•</span><bdi>{fmtRelative(r.createdAt)}</bdi>
                        </div>
                      </div>
                      <RequestStateBadge state={r.state} />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="num font-medium text-ink-800"><bdi>{fmtUsd(r.budgetMinUsd)} – {fmtUsd(r.budgetMaxUsd)}</bdi></span>
                      {r.assignee ? (
                        <span className="flex min-w-0 items-center gap-1.5 text-ink-700"><Avatar name={r.assignee.name} size="xs" /><span className="truncate">{r.assignee.name}</span></span>
                      ) : <span className="text-ink-400">{t('requests.unassigned')}</span>}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
    </>
  );
}

function RequestDetail({ id, scope }: { id: number; scope: Scope }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['requests', 'detail', id], queryFn: () => api.requests.get(id) });
  const [dialog, setDialog] = useState<RequestAction | null>(null);

  const act = useMutation({
    mutationFn: (v: { action: RequestAction; payload?: Parameters<typeof api.requests.act>[2] }) => api.requests.act(id, v.action, v.payload),
    onSuccess: (updated) => {
      qc.setQueryData(['requests', 'detail', id], updated);
      void qc.invalidateQueries({ queryKey: ['requests'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      setDialog(null);
    },
  });

  if (q.isPending) return <PaneFill><Loading /></PaneFill>;
  if (q.isError) return <PaneFill><ErrorState error={q.error} onRetry={() => q.refetch()} /></PaneFill>;
  const r = q.data;

  // Buttons = (transitions legal in ST-02) ∩ (permissions this staff member holds).
  const actions = allowedActions(REQUEST_MACHINE, r.state)
    .filter((a) => !OFFER_ACTIONS.includes(a) && can(permissions, ACTION_PERMISSION[a]));
  const canOffer = allowedActions(REQUEST_MACHINE, r.state).some((a) => OFFER_ACTIONS.includes(a)) && can(permissions, 'offers.send');

  const runDirect = (a: RequestAction) => (['reject', 'close', 'merge', 'accept_and_assign'].includes(a) ? setDialog(a) : act.mutate({ action: a }));

  return (
    <div className="flex min-h-full flex-1 animate-fade-in flex-col">
      <div className={cn('border-b border-line py-6', GUTTER)}>
        <Link to={`/requests/${scope}`} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-500 hover:text-ink-900 lg:hidden">
          <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />{t('common.back')}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2"><span className="num text-xs font-medium text-ink-500">{r.reference}</span><RequestStateBadge state={r.state} /></div>
            <h2 className="mt-2 text-xl font-semibold leading-snug tracking-tight text-ink-950">
              {r.propertyType} {t(r.purpose === 'sale' ? 'common.forSale' : 'common.forRent')} — {r.neighborhoods.join('، ')}
            </h2>
          </div>
          <div className="text-end">
            <div className="text-xs text-ink-500">{t('requests.budget')}</div>
            <div className="num mt-0.5 whitespace-nowrap text-xl font-semibold tracking-tight text-ink-950"><bdi>{fmtUsd(r.budgetMinUsd)} – {fmtUsd(r.budgetMaxUsd)}</bdi></div>
          </div>
        </div>
      </div>

      {act.isError && !dialog && (
        <Banner tone="red" icon={<AlertCircle />}><span role="alert">{(act.error as ApiError).message}</span></Banner>
      )}

      <Section>
        <SectionHeader title={t('requests.details')} />
        <dl className={cn('grid pb-1 sm:grid-cols-2 sm:gap-x-10', GUTTER)}>
          <Prop label={t('requests.seeker')}>
            <span className="inline-flex items-center gap-2 font-medium"><Avatar name={r.seekerName} size="xs" />{r.seekerName}</span>
          </Prop>
          <Prop label={t('requests.phone')}><MaskedPhone masked={r.seekerPhoneMasked} subject={{ type: 'request', id: r.id }} /></Prop>
          <Prop label={t('requests.assignee')}>
            {r.assignee
              ? <span className="inline-flex items-center gap-2"><Avatar name={r.assignee.name} size="xs" />{r.assignee.name}</span>
              : <span className="text-ink-400">{t('requests.unassigned')}</span>}
          </Prop>
          <Prop label={r.firstOfferAt && r.acceptedAt ? t('requests.firstOffer') : t('requests.waitingFor')}>
            <span className="num inline-flex items-center gap-1.5"><Clock className="size-3.5 text-ink-400" aria-hidden />
              {r.firstOfferAt && r.acceptedAt ? `${hoursBetween(r.acceptedAt, r.firstOfferAt)} ${t('kpis.hours')}` : fmtRelative(r.createdAt)}
            </span>
          </Prop>
          {r.rooms && <Prop label={t('requests.rooms')}><span className="num font-medium">{r.rooms}</span></Prop>}
        </dl>
        {r.notes && (
          <div className={cn('pb-5', GUTTER)}>
            <div className="border-t border-line pt-3.5">
              <div className="text-[13px] text-ink-500">{t('requests.notes')}</div>
              <p className="mt-1 text-[13.5px] leading-relaxed text-ink-800">{r.notes}</p>
            </div>
          </div>
        )}
      </Section>

      {canOffer && <MatchesPanel request={r} sending={act.isPending} onSend={(listingIds, note) =>
        act.mutate({ action: r.state === 'active_viewing' ? 'new_offer' : 'send_offer', payload: { listingIds, note } })} />}

      <section className="flex-1">
        <SectionHeader icon={<History />} title={t('requests.timeline')} />
        <ol className={cn('pb-8 pt-2', GUTTER)}>
          {[...r.timeline].reverse().map((e, i, all) => {
            const Icon = { state: CircleDot, offer: Send, reply: MessageSquare, note: StickyNote }[e.kind];
            const tone = { state: 'bg-ink-100 text-ink-700', offer: 'bg-brand-50 text-brand-700', reply: 'bg-sky-100/70 text-sky-700', note: 'bg-amber-100/70 text-amber-700' }[e.kind];
            return (
              <li key={i} className="relative flex gap-3.5 pb-5 last:pb-0">
                {i < all.length - 1 && <span aria-hidden className="absolute start-[13.5px] top-8 bottom-1 w-px bg-line" />}
                <span className={cn('relative grid size-7 shrink-0 place-items-center rounded-full ring-4 ring-surface', tone)}><Icon className={cn('size-3.5', e.kind === 'offer' && 'rtl:-scale-x-100')} /></span>
                <div className="min-w-0 pt-0.5">
                  <p className="text-[13.5px] text-ink-950">{e.text}</p>
                  <p className="num mt-0.5 text-xs text-ink-500">{e.actor} · {fmtDateTime(e.at)}</p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {actions.length > 0 && (
        <ActionBar>
          {actions.map((a) => (
            <Button key={a} variant={a === 'accept_and_assign' ? 'primary' : a === 'reject' || a === 'close' ? 'danger' : 'secondary'}
              loading={act.isPending && act.variables?.action === a && !dialog} onClick={() => runDirect(a)}>
              {a === 'accept_and_assign' && <UserCheck />}
              {t(`requests.actions.${a}`)}
            </Button>
          ))}
        </ActionBar>
      )}

      <ReasonDialog
        open={dialog === 'reject' || dialog === 'close'}
        title={dialog ? t(`requests.actions.${dialog}`) : ''}
        confirmLabel={t('common.confirm')} danger loading={act.isPending} error={act.error as ApiError | null}
        onClose={() => setDialog(null)} onConfirm={({ reason }) => act.mutate({ action: dialog!, payload: { reason } })}
      />
      <AssignDialog open={dialog === 'accept_and_assign'} loading={act.isPending} onClose={() => setDialog(null)}
        onConfirm={(assigneeId, note) => act.mutate({ action: 'accept_and_assign', payload: { assigneeId, note } })} />
      <MergeDialog open={dialog === 'merge'} loading={act.isPending} onClose={() => setDialog(null)}
        onConfirm={(mergeIntoId) => act.mutate({ action: 'merge', payload: { mergeIntoId } })} />
    </div>
  );
}

function MatchesPanel({ request, sending, onSend }: { request: PropertyRequest; sending: boolean; onSend: (ids: number[], note?: string) => void }) {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['requests', 'matches', request.id], queryFn: () => api.requests.matches(request.id) });
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [note, setNote] = useState('');
  const toggle = (id: number) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <Section>
      <SectionHeader icon={<Sparkles />} title={t('requests.matches')} aside={q.data && <Badge>{q.data.length}</Badge>} />
      {q.isPending ? <SkeletonList rows={3} className="border-t border-line" /> : q.isError ? <ErrorState error={q.error} /> : (
        <>
          <ul className="divide-y divide-line border-t border-line">
            {q.data.map((m) => {
              const on = picked.has(m.listing.id);
              const score = Math.round(m.score * 100);
              return (
                <li key={m.listing.id}>
                  <label className={cn('flex cursor-pointer items-center gap-3.5 py-3 transition-colors', GUTTER, on ? 'bg-brand-50/70' : 'hover:bg-ink-100/40')}>
                    <input type="checkbox" className="size-4 shrink-0 rounded accent-brand-600" checked={on} onChange={() => toggle(m.listing.id)} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium text-ink-950">{m.listing.title}</div>
                      <div className="num mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
                        <bdi className="font-medium text-ink-700">{m.listing.reference}</bdi>
                        <span aria-hidden className="text-ink-300">•</span><bdi>{fmtNumber(m.listing.areaM2)} {t('review.area')}</bdi>
                        <span aria-hidden className="text-ink-300">•</span><span className="inline-flex items-center gap-1"><Building className="size-3" aria-hidden /><bdi>{m.listing.publisherName}</bdi></span>
                      </div>
                    </div>
                    <div className="num shrink-0 text-end">
                      <div className="text-[13.5px] font-semibold text-ink-950">{fmtUsd(m.listing.priceUsd)}</div>
                      <div className="mt-1 flex items-center justify-end gap-1.5">
                        <span className="h-1 w-10 overflow-hidden rounded-full bg-ink-100"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${score}%` }} /></span>
                        <span className="text-[11px] font-medium text-brand-700">{score}%</span>
                      </div>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className={cn('flex flex-col gap-2 border-t border-line bg-paper/60 py-3 sm:flex-row', GUTTER)}>
            <input className={cn(inputClass, 'h-9 py-0')} placeholder={t('common.note')} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button variant="primary" className="whitespace-nowrap" disabled={!picked.size} loading={sending} onClick={() => { onSend([...picked], note || undefined); setPicked(new Set()); setNote(''); }}>
              <Send className="rtl:-scale-x-100" />{t('requests.sendSelected')}
              {picked.size > 0 && <span className="num rounded-full bg-white/20 px-1.5 text-[11px]">{picked.size}</span>}
            </Button>
          </div>
        </>
      )}
    </Section>
  );
}

function AssignDialog({ open, loading, onClose, onConfirm }: { open: boolean; loading: boolean; onClose: () => void; onConfirm: (id: string, note?: string) => void }) {
  const { t } = useTranslation();
  const user = useCurrentUser()!;
  const canAssignOthers = can(usePermissions(), 'requests.assign');
  const staff = useQuery({ queryKey: ['assignees'], queryFn: api.requests.assignees, enabled: open && canAssignOthers });
  const [assignee, setAssignee] = useState<string>(user.id);
  const [note, setNote] = useState('');

  return (
    <Dialog open={open} onClose={onClose} title={t('requests.actions.accept_and_assign')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={loading} onClick={() => onConfirm(assignee, note || undefined)}><UserCheck />{t('common.confirm')}</Button>
      </>
    }>
      <div className="space-y-4">
        {canAssignOthers ? (
          <Field label={t('requests.assignTo')}>
            <select className={inputClass} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value={user.id}>{user.full_name}</option>
              {staff.data?.filter((m) => m.id !== user.id).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
        ) : (
          <div className="flex items-center gap-3 rounded-xl border border-line bg-ink-100/30 px-3.5 py-3">
            <Avatar name={user.full_name} size="sm" />
            <div className="leading-tight"><div className="text-[11.5px] text-ink-500">{t('requests.assignTo')}</div><div className="text-[13.5px] font-medium text-ink-950">{user.full_name}</div></div>
          </div>
        )}
        <Field label={t('common.note')}><textarea className={`${inputClass} min-h-20 resize-y`} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function MergeDialog({ open, loading, onClose, onConfirm }: { open: boolean; loading: boolean; onClose: () => void; onConfirm: (id: number) => void }) {
  const { t } = useTranslation();
  const [target, setTarget] = useState('');
  return (
    <Dialog open={open} onClose={onClose} title={t('requests.actions.merge')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={loading} disabled={!target} onClick={() => onConfirm(Number(target))}>{t('common.confirm')}</Button>
      </>
    }>
      <Field label={t('requests.mergeInto')}>
        <input className={`${inputClass} num`} dir="ltr" inputMode="numeric" value={target} onChange={(e) => setTarget(e.target.value.replace(/\D/g, ''))} />
      </Field>
    </Dialog>
  );
}
