import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CircleSlash, Handshake } from 'lucide-react';
import { api } from '@/api';
import type { InquiryStage } from '@/api/modules/brokerage';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { StageTrack } from '@/components/ui/StageTrack';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { ExportButton } from '@/components/ui/ExportButton';
import { ErrorState, Loading } from '@/components/ui/States';
import { Banner, GUTTER, Prop, SectionHeader } from '@/components/ui/Section';
import { MaskedPhone } from '@/components/domain/MaskedPhone';
import { PersonName } from '@/components/domain/PersonName';
import { AssignDialog } from '@/features/shared/AssignDialog';
import { fmtAmount, fmtDate, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { ConsentsRegister, TermsDetail, TermsIndex } from './terms/BrokerageTerms';

const STAGE_TONE: Record<InquiryStage, Tone> = {
  new: 'sky', contacted: 'amber', viewing: 'amber', negotiation: 'amber', deal: 'green', closed_without_deal: 'neutral',
};

export function InquiriesPage() {
  const splat = useParams()['*'] ?? '';
  if (splat === 'terms') return <TermsIndex tabs={<InquiryTabs />} />;
  if (splat.startsWith('terms/')) return <TermsDetail id={splat.slice('terms/'.length)} />;
  if (splat === 'consents') return <ConsentsRegister tabs={<InquiryTabs />} />;
  if (splat === 'reports') return <Reports />;
  if (splat) return <InquiryDetail id={splat} />;
  return <InquiryIndex />;
}

function tabs(t: (k: string) => string, permissions: readonly string[]) {
  return [
    { to: '/inquiries', label: t('brokerage.tabs.inquiries'), end: true },
    ...(can(permissions, 'brokerage_terms.view') ? [{ to: '/inquiries/terms', label: t('brokerage.tabs.terms') }, { to: '/inquiries/consents', label: t('brokerage.tabs.consents') }] : []),
    ...(can(permissions, 'brokerage_reports.view') ? [{ to: '/inquiries/reports', label: t('brokerage.tabs.reports') }] : []),
  ];
}

/** The section tabs, for the brokerage-terms screens in ./terms. */
function InquiryTabs() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  return <TabLinks items={tabs(t, permissions)} />;
}

function InquiryIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [stage, setStage] = useState('');
  const q = useQuery({
    queryKey: ['inquiries', { page, stage }],
    queryFn: () => api.brokerage.inquiries({ page, stage: (stage || undefined) as InquiryStage | undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={Handshake} title={t('nav.inquiries')} subtitle={t('brokerage.subtitle')} tabs={<TabLinks items={tabs(t, permissions)} />} />
      <FilterBar>
        <FilterSelect label={t('brokerage.stage')} value={stage} onChange={(v) => { setStage(v); setPage(1); }}
          options={['new', 'contacted', 'viewing', 'negotiation', 'deal', 'closed_without_deal'].map((s) => ({ value: s, label: t(`brokerage.stages.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/inquiries/${r.id}`)} empty={t('ui.noResults')} emptyIcon={<Handshake />}
        columns={[
          { key: 'listing', header: t('brokerage.cols.listing'), cell: (r) => <span className="num">{r.listing.reference}</span> },
          { key: 'seeker', header: t('brokerage.cols.seeker'), cell: (r) => <PersonName name={r.seeker.display_name} role="seeker" phoneMasked={r.seeker.phone_masked} /> },
          { key: 'stage', header: t('brokerage.stage'), cell: (r) => <Badge dot tone={STAGE_TONE[r.stage]}>{t(`brokerage.stages.${r.stage}`)}</Badge> },
          { key: 'asg', header: t('ui.assignTo'), cell: (r) => r.assigned_staff?.full_name ?? t('ui.unassigned') },
        ]} />
    </>
  );
}

function InquiryDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['inquiries', id], queryFn: () => api.brokerage.inquiry(id) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['inquiries'] }); };
  const [assign, setAssign] = useState(false);
  const [dealOpen, setDealOpen] = useState(false);
  const [collectOpen, setCollectOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const assignMut = useMutation({ mutationFn: (staffId: string) => api.brokerage.assign(id, staffId), onSuccess: () => { setAssign(false); refresh(); } });
  const stageMut = useMutation({ mutationFn: (stage: InquiryStage) => api.brokerage.setStage(id, { stage }), onSuccess: refresh });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  const commission = row.commission;
  return (
    <>
      <PageHeader back="/inquiries" title={row.listing.reference} meta={<Badge dot tone={STAGE_TONE[row.stage]}>{t(`brokerage.stages.${row.stage}`)}</Badge>}
        actions={
          <>
            {can(permissions, 'inquiries.assign') && <Button size="sm" variant="secondary" onClick={() => setAssign(true)}>{t('ui.assign')}</Button>}
            {row.next_stage && can(permissions, 'inquiries.update') && (
              <Button size="sm" variant="primary" loading={stageMut.isPending} onClick={() => stageMut.mutate(row.next_stage!)}>{t(`brokerage.stages.${row.next_stage}`)}</Button>
            )}
            {row.can_record_deal && can(permissions, 'deals.create') && <Button size="sm" variant="primary" onClick={() => setDealOpen(true)}>{t('brokerage.recordDeal')}</Button>}
            {row.deal && !commission && can(permissions, 'commissions.record') && <CommissionForm inquiryId={id} onDone={refresh} />}
            {commission && commission.status !== 'collected' && can(permissions, 'commissions.collect') && <Button size="sm" variant="primary" onClick={() => setCollectOpen(true)}>{t('brokerage.collect')}</Button>}
            {commission && can(permissions, 'commissions.adjust') && <Button size="sm" variant="secondary" onClick={() => setAdjustOpen(true)}>{t('brokerage.adjust')}</Button>}
          </>
        } />
      {row.stage === 'closed_without_deal' ? (
        <Banner tone="amber" icon={<CircleSlash />}>{t('brokerage.stages.closed_without_deal')}{row.close_reason && <p className="mt-0.5 text-xs">{row.close_reason}</p>}</Banner>
      ) : (
        <StageTrack label={t('brokerage.stage')} current={row.stage}
          steps={(['new', 'contacted', 'viewing', 'negotiation', 'deal'] as const).map((key) => ({ key, label: t(`brokerage.stages.${key}`) }))} />
      )}
      <dl className={cn('grid gap-x-10 border-b border-line py-6 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('brokerage.cols.seeker')}><PersonName name={row.seeker.display_name} role="seeker" /></Prop>
        <Prop label={t('brokerage.seekerPhone')}><MaskedPhone masked={row.seeker.phone_masked ?? null} onReveal={(purpose) => api.brokerage.revealSeeker(id, purpose)} /></Prop>
        {row.owner && <Prop label={t('brokerage.owner')}><PersonName name={row.owner.display_name} role="owner" /></Prop>}
        {row.owner && <Prop label={t('brokerage.ownerPhone')}><MaskedPhone masked={row.owner.phone_masked} onReveal={(purpose) => api.brokerage.revealOwner(id, purpose)} /></Prop>}
        <Prop label={t('ui.assignTo')}>{row.assigned_staff?.full_name ?? t('ui.unassigned')}</Prop>
        <Prop label={t('ui.createdAt')}>{fmtDateTime(row.created_at)}</Prop>
      </dl>
      {(row.deal || commission) && (
        <div className="grid gap-px border-b border-line bg-line sm:grid-cols-3 [&>*]:bg-surface">
          {row.deal && <Money label={t('brokerage.deal')} amount={row.deal.deal_value} currency={row.deal.currency} note={fmtDate(row.deal.deal_date)} />}
          {commission && <Money label={t('brokerage.commission')} amount={commission.amount} currency={commission.currency} note={t(`brokerage.commissionStatus.${commission.status}`)} />}
          {commission && <Money label={t('brokerage.remaining')} amount={commission.remaining_amount} currency={commission.currency} />}
        </div>
      )}
      {commission?.collections?.length ? (
        <section>
          <SectionHeader title={t('brokerage.collections')} />
          <ul className={cn('pb-6', GUTTER)}>
            {commission.collections.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line py-3 text-[13.5px]">
                <span className={cn('num font-semibold text-ink-950', c.reversed_at && 'line-through opacity-60')}>{fmtAmount(c.amount, commission.currency)}</span>
                <span className="num text-ink-500">{fmtDate(c.collected_on)}</span>
                <span className="min-w-0 flex-1 text-ink-700">{c.method_note}</span>
                {c.reversed_at && <Badge tone="red">{t('brokerage.reversed')}</Badge>}
                {!c.reversed_at && can(permissions, 'commissions.adjust') && (
                  <ReverseButton inquiryId={id} collectionId={c.id} onDone={refresh} />
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <AssignDialog open={assign} onClose={() => setAssign(false)} eligible={['inquiries.view']} currentId={row.assigned_staff?.id}
        loading={assignMut.isPending} error={assignMut.error} onAssign={(staffId) => assignMut.mutate(staffId)} />
      <DealDialog open={dealOpen} onClose={() => setDealOpen(false)} inquiryId={id} onDone={() => { setDealOpen(false); refresh(); }} />
      <CollectDialog open={collectOpen} onClose={() => setCollectOpen(false)} inquiryId={id} onDone={() => { setCollectOpen(false); refresh(); }} />
      <AdjustDialog open={adjustOpen} onClose={() => setAdjustOpen(false)} inquiryId={id} onDone={() => { setAdjustOpen(false); refresh(); }} />
    </>
  );
}

function Money({ label, amount, currency, note }: { label: string; amount: string; currency: string; note?: string }) {
  return (
    <div className={cn('py-5', GUTTER)}>
      <p className="text-[13px] text-ink-600">{label}</p>
      <p className="mt-2 font-display text-[22px] font-semibold leading-tight text-ink-950">{fmtAmount(amount, currency)}</p>
      {note && <p className="mt-1 text-[12.5px] text-ink-500">{note}</p>}
    </div>
  );
}

function DealDialog({ open, onClose, inquiryId, onDone }: { open: boolean; onClose: () => void; inquiryId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [currency, setCurrency] = useState<'SYP' | 'USD'>('USD');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const mut = useMutation({
    mutationFn: () => api.brokerage.recordDeal(inquiryId, { deal_value: value, currency, deal_date: date }),
    onSuccess: onDone,
  });
  return (
    <Dialog open={open} onClose={onClose} title={t('brokerage.recordDeal')} footer={
      <><Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={mut.isPending} onClick={() => mut.mutate()}>{t('common.confirm')}</Button></>
    }>
      <div className="space-y-3">
        <Field label={t('brokerage.dealValue')}><input className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} /></Field>
        <Field label={t('brokerage.currency')}>
          <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value as 'SYP' | 'USD')}><option>USD</option><option>SYP</option></select>
        </Field>
        <Field label={t('brokerage.dealDate')}><input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function CollectDialog({ open, onClose, inquiryId, onDone }: { open: boolean; onClose: () => void; inquiryId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const mut = useMutation({
    mutationFn: () => api.brokerage.collectCommission(inquiryId, { collected_at: date, method_note: note, ...(amount ? { amount } : {}) }),
    onSuccess: onDone,
  });
  return (
    <Dialog open={open} onClose={onClose} title={t('brokerage.collect')} footer={
      <><Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={mut.isPending} disabled={note.trim().length < 3} onClick={() => mut.mutate()}>{t('common.confirm')}</Button></>
    }>
      <div className="space-y-3">
        <Field label={t('brokerage.collectAmount')} hint={t('brokerage.collectHint')}><input className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label={t('brokerage.method')}><input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label={t('brokerage.collectedAt')}><input className={inputClass} type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function AdjustDialog({ open, onClose, inquiryId, onDone }: { open: boolean; onClose: () => void; inquiryId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const mut = useMutation({ mutationFn: () => api.brokerage.adjustCommission(inquiryId, amount, reason), onSuccess: onDone });
  return (
    <Dialog open={open} onClose={onClose} title={t('brokerage.adjust')} footer={
      <><Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={mut.isPending} disabled={reason.trim().length < 3} onClick={() => mut.mutate()}>{t('common.confirm')}</Button></>
    }>
      <div className="space-y-3">
        <Field label={t('brokerage.commission')}><input className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label={t('common.reason')}><textarea className={inputClass} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function ReverseButton({ inquiryId, collectionId, onDone }: { inquiryId: string; collectionId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const mut = useMutation({ mutationFn: (reason: string) => api.brokerage.reverseCollection(inquiryId, collectionId, reason), onSuccess: () => { setOpen(false); onDone(); } });
  return (
    <>
      <Button size="sm" variant="danger" onClick={() => setOpen(true)}>{t('brokerage.reverse')}</Button>
      <ConfirmDialog open={open} onClose={() => setOpen(false)} title={t('brokerage.reverse')} reason="required" confirmLabel={t('common.confirm')}
        loading={mut.isPending} error={mut.error} onConfirm={(reason) => reason && mut.mutate(reason)} />
    </>
  );
}

function CommissionForm({ inquiryId, onDone }: { inquiryId: string; onDone: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<'SYP' | 'USD'>('USD');
  const mut = useMutation({ mutationFn: () => api.brokerage.recordCommission(inquiryId, { amount, currency }), onSuccess: () => { setOpen(false); onDone(); } });
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>{t('brokerage.recordCommission')}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={t('brokerage.recordCommission')} footer={
        <Button size="sm" variant="primary" loading={mut.isPending} onClick={() => mut.mutate()}>{t('common.confirm')}</Button>
      }>
        <Field label={t('brokerage.commission')}><input className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label={t('brokerage.currency')}>
          <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value as 'SYP' | 'USD')}><option>USD</option><option>SYP</option></select>
        </Field>
      </Dialog>
    </>
  );
}

function Reports() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const q = useQuery({ queryKey: ['brokerage-report', month], queryFn: () => api.brokerage.monthlyReport(month) });
  return (
    <>
      <PageHeader icon={Handshake} title={t('brokerage.tabs.reports')} tabs={<TabLinks items={tabs(t, permissions)} />}
        actions={can(permissions, 'brokerage_reports.export') ? <ExportButton run={() => api.brokerage.exportMonthly(month)} /> : undefined} />
      <FilterBar>
        <input type="month" aria-label={t('brokerage.tabs.reports')} className={cn(inputClass, 'h-9 w-auto py-0')} value={month} onChange={(e) => setMonth(e.target.value)} />
      </FilterBar>
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <DataTable query={{ ...q, data: q.data.employees }} rowKey={(r) => r.staff_id} empty={t('ui.noResults')}
          columns={[
            { key: 'name', header: t('brokerage.cols.staff'), cell: (r) => r.staff_name ?? r.staff_id },
            { key: 'inq', header: t('brokerage.tabs.inquiries'), cell: (r) => r.inquiries_assigned },
            { key: 'deals', header: t('brokerage.deal'), cell: (r) => r.deals_count },
            { key: 'col', header: t('brokerage.collect'), cell: (r) => Object.entries(r.commissions_collected).map(([c, a]) => fmtAmount(a, c)).join('، ') || '—' },
          ]} />
      )}
    </>
  );
}
