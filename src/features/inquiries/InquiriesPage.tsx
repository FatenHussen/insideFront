import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Handshake } from 'lucide-react';
import { api } from '@/api';
import type { InquiryStage } from '@/api/modules/brokerage';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { ExportButton } from '@/components/ui/ExportButton';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { MaskedPhone } from '@/components/domain/MaskedPhone';
import { PersonName } from '@/components/domain/PersonName';
import { AssignDialog } from '@/features/shared/AssignDialog';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export function InquiriesPage() {
  const splat = useParams()['*'] ?? '';
  if (splat === 'terms') return <Terms />;
  if (splat === 'consents') return <Consents />;
  if (splat === 'reports') return <Reports />;
  if (splat) return <InquiryDetail id={splat} />;
  return <InquiryIndex />;
}

function tabs(t: (k: string) => string, permissions: readonly string[]) {
  return [
    { to: '/inquiries', label: t('brokerage.tabs.inquiries') },
    ...(can(permissions, 'brokerage_terms.view') ? [{ to: '/inquiries/terms', label: t('brokerage.tabs.terms') }, { to: '/inquiries/consents', label: t('brokerage.tabs.consents') }] : []),
    ...(can(permissions, 'brokerage_reports.view') ? [{ to: '/inquiries/reports', label: t('brokerage.tabs.reports') }] : []),
  ];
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
          { key: 'stage', header: t('brokerage.stage'), cell: (r) => <Badge>{t(`brokerage.stages.${r.stage}`)}</Badge> },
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
      <PageHeader title={row.listing.reference} subtitle={t(`brokerage.stages.${row.stage}`)}
        actions={
          <>
            {can(permissions, 'inquiries.assign') && <Button size="sm" variant="secondary" onClick={() => setAssign(true)}>{t('ui.assign')}</Button>}
            {row.next_stage && can(permissions, 'inquiries.update') && (
              <Button size="sm" loading={stageMut.isPending} onClick={() => stageMut.mutate(row.next_stage!)}>{t(`brokerage.stages.${row.next_stage}`)}</Button>
            )}
            {row.can_record_deal && can(permissions, 'deals.create') && <Button size="sm" onClick={() => setDealOpen(true)}>{t('brokerage.recordDeal')}</Button>}
            {row.deal && !commission && can(permissions, 'commissions.record') && <CommissionForm inquiryId={id} onDone={refresh} />}
            {commission && commission.status !== 'collected' && can(permissions, 'commissions.collect') && <Button size="sm" onClick={() => setCollectOpen(true)}>{t('brokerage.collect')}</Button>}
            {commission && can(permissions, 'commissions.adjust') && <Button size="sm" variant="secondary" onClick={() => setAdjustOpen(true)}>{t('brokerage.adjust')}</Button>}
          </>
        } />
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('brokerage.cols.seeker')}><PersonName name={row.seeker.display_name} role="seeker" /></Prop>
        <Prop label={t('brokerage.seekerPhone')}><MaskedPhone masked={row.seeker.phone_masked ?? null} onReveal={(purpose) => api.brokerage.revealSeeker(id, purpose)} /></Prop>
        {row.owner && <Prop label={t('brokerage.owner')}><PersonName name={row.owner.display_name} role="owner" /></Prop>}
        {row.owner && <Prop label={t('brokerage.ownerPhone')}><MaskedPhone masked={row.owner.phone_masked} onReveal={(purpose) => api.brokerage.revealOwner(id, purpose)} /></Prop>}
        {row.deal && <Prop label={t('brokerage.deal')}>{row.deal.deal_value} {row.deal.currency}</Prop>}
        {commission && <Prop label={t('brokerage.commission')}>{commission.amount} {commission.currency} · {t(`brokerage.commissionStatus.${commission.status}`)}</Prop>}
        {commission && <Prop label={t('brokerage.remaining')}>{commission.remaining_amount}</Prop>}
      </div>
      {commission?.collections?.length ? (
        <div className={cn('pb-6', GUTTER)}>
          <h2 className="mb-2 text-[13px] font-semibold">{t('brokerage.collections')}</h2>
          <ul className="divide-y divide-line border-y border-line">
            {commission.collections.map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2 text-[13px]">
                <span>{c.amount} · {c.collected_on} · {c.method_note}{c.reversed_at ? ` · ${t('brokerage.reversed')}` : ''}</span>
                {!c.reversed_at && can(permissions, 'commissions.adjust') && (
                  <ReverseButton inquiryId={id} collectionId={c.id} onDone={refresh} />
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <AssignDialog open={assign} onClose={() => setAssign(false)} eligible={['inquiries.view']} currentId={row.assigned_staff?.id}
        loading={assignMut.isPending} error={assignMut.error} onAssign={(staffId) => assignMut.mutate(staffId)} />
      <DealDialog open={dealOpen} onClose={() => setDealOpen(false)} inquiryId={id} onDone={() => { setDealOpen(false); refresh(); }} />
      <CollectDialog open={collectOpen} onClose={() => setCollectOpen(false)} inquiryId={id} onDone={() => { setCollectOpen(false); refresh(); }} />
      <AdjustDialog open={adjustOpen} onClose={() => setAdjustOpen(false)} inquiryId={id} onDone={() => { setAdjustOpen(false); refresh(); }} />
    </>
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
        <Button size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>{t('common.confirm')}</Button></>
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
        <Button size="sm" loading={mut.isPending} disabled={note.trim().length < 3} onClick={() => mut.mutate()}>{t('common.confirm')}</Button></>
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
        <Button size="sm" loading={mut.isPending} disabled={reason.trim().length < 3} onClick={() => mut.mutate()}>{t('common.confirm')}</Button></>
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
        <Button size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>{t('common.confirm')}</Button>
      }>
        <Field label={t('brokerage.commission')}><input className={inputClass} value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
        <Field label={t('brokerage.currency')}>
          <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value as 'SYP' | 'USD')}><option>USD</option><option>SYP</option></select>
        </Field>
      </Dialog>
    </>
  );
}

function Terms() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['terms', page], queryFn: () => api.brokerage.terms({ page }) });
  return (
    <>
      <PageHeader icon={Handshake} title={t('brokerage.tabs.terms')} tabs={<TabLinks items={tabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'n', header: '#', cell: (r) => r.version_number },
          { key: 'title', header: t('brokerage.cols.title'), cell: (r) => r.title_ar },
          { key: 'status', header: t('ui.status'), cell: (r) => r.status },
          { key: 'c', header: t('brokerage.consents'), cell: (r) => r.consents_count ?? '—' },
        ]} />
    </>
  );
}

function Consents() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [listing, setListing] = useState('');
  const q = useQuery({
    queryKey: ['consents', page, listing],
    queryFn: () => api.brokerage.searchConsents({ page, listing_reference: listing.trim() || undefined }),
  });
  return (
    <>
      <PageHeader icon={Handshake} title={t('brokerage.tabs.consents')} tabs={<TabLinks items={tabs(t, permissions)} />} />
      <FilterBar><SearchInput value={listing} onChange={(v) => { setListing(v); setPage(1); }} placeholder={t('brokerage.listingRef')} /></FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'owner', header: t('brokerage.owner'), cell: (r) => r.owner?.display_name ?? r.user_id },
          { key: 'ver', header: t('brokerage.tabs.terms'), cell: (r) => r.version_number },
          { key: 'at', header: t('brokerage.acceptedAt'), cell: (r) => fmtDateTime(r.accepted_at) },
          { key: 'lst', header: t('brokerage.cols.listing'), cell: (r) => r.listings?.map((l) => l.reference).join(', ') || '—' },
        ]} />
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
        <input type="month" className="h-9 rounded-lg border border-line-strong px-3" value={month} onChange={(e) => setMonth(e.target.value)} />
      </FilterBar>
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <DataTable query={{ ...q, data: q.data.employees }} rowKey={(r) => r.staff_id} empty={t('ui.noResults')}
          columns={[
            { key: 'name', header: t('brokerage.cols.staff'), cell: (r) => r.staff_name ?? r.staff_id },
            { key: 'inq', header: t('brokerage.tabs.inquiries'), cell: (r) => r.inquiries_assigned },
            { key: 'deals', header: t('brokerage.deal'), cell: (r) => r.deals_count },
            { key: 'col', header: t('brokerage.collect'), cell: (r) => Object.entries(r.commissions_collected).map(([c, a]) => `${a} ${c}`).join(' · ') || '—' },
          ]} />
      )}
    </>
  );
}
