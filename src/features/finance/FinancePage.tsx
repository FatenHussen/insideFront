import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { ExportButton } from '@/components/ui/ExportButton';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export function FinancePage() {
  const splat = useParams()['*'] ?? '';
  const [tab, id] = splat.split('/');
  if (tab === 'transactions') return <Transactions />;
  if (tab === 'social') return <Social />;
  if (tab === 'settings') return <PaySettings />;
  if (id) return <PaymentDetail id={id} />;
  return <Payments />;
}

function financeTabs(t: (k: string) => string, permissions: readonly string[]) {
  return [
    ...(can(permissions, 'payments.view') ? [
      { to: '/finance', label: t('payments.tabs.payments') },
      { to: '/finance/transactions', label: t('payments.tabs.transactions') },
      { to: '/finance/settings', label: t('payments.tabs.settings') },
    ] : []),
    ...(can(permissions, 'social_publications.manage') ? [{ to: '/finance/social', label: t('social.tabs.list') }] : []),
  ];
}

function Payments() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const q = useQuery({
    queryKey: ['payments', { page, status }],
    queryFn: () => api.payments.list({ page, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_PAYMENTS" />;
  return (
    <>
      <PageHeader icon={Wallet} title={t('nav.finance')} subtitle={t('payments.subtitle')} tabs={<TabLinks items={financeTabs(t, permissions)} />}
        actions={can(permissions, 'payments.export') ? <ExportButton run={() => api.payments.exportCsv({ status: status || undefined })} /> : undefined} />
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={['pending', 'paid', 'failed', 'expired', 'refunded'].map((s) => ({ value: s, label: s }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/finance/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'ref', header: t('payments.cols.reference'), cell: (r) => <span className="num">{r.reference}</span> },
          { key: 'purpose', header: t('payments.cols.purpose'), cell: (r) => r.purpose },
          { key: 'amount', header: t('payments.cols.amount'), cell: (r) => fmtAmount(r.price.amount, r.price.currency) },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.created_at) },
        ]} />
    </>
  );
}

function PaymentDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['payments', id], queryFn: () => api.payments.get(id) });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['payments'] }); };
  const reconcile = useMutation({ mutationFn: () => api.payments.reconcile(id), onSuccess: refresh });
  const fulfil = useMutation({ mutationFn: () => api.payments.fulfil(id), onSuccess: refresh });
  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_PAYMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const p = q.data.payment;
  return (
    <>
      <PageHeader title={p.reference} subtitle={p.status}
        actions={can(permissions, 'payments.reconcile') && (
          <>
            <Button size="sm" loading={reconcile.isPending} onClick={() => reconcile.mutate()}>{t('payments.reconcile')}</Button>
            <Button size="sm" variant="secondary" loading={fulfil.isPending} onClick={() => fulfil.mutate()}>{t('payments.fulfil')}</Button>
          </>
        )} />
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('payments.cols.amount')}>{fmtAmount(p.price.amount, p.price.currency)}</Prop>
        <Prop label={t('payments.method')}>{p.method}</Prop>
        <Prop label={t('payments.reconciliation')}>{p.reconciliation_status}</Prop>
        {p.fulfillment_error && <Prop label={t('payments.fulfilError')}>{p.fulfillment_error}</Prop>}
      </div>
    </>
  );
}

function Transactions() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['account-transactions', page],
    queryFn: () => api.payments.transactions({ page }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_PAYMENTS" />;
  return (
    <>
      <PageHeader icon={Wallet} title={t('payments.tabs.transactions')} tabs={<TabLinks items={financeTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'type', header: t('payments.cols.type'), cell: (r) => r.type },
          { key: 'usd', header: 'USD', cell: (r) => r.amount_usd },
          { key: 'col', header: t('payments.cols.amount'), cell: (r) => `${r.amount_collected.amount} ${r.amount_collected.currency}` },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.occurred_at) },
        ]} />
    </>
  );
}

function Social() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [publishId, setPublishId] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const q = useQuery({
    queryKey: ['social-publications', page],
    queryFn: () => api.social.list({ page }),
    placeholderData: keepPreviousData,
  });
  const publish = useMutation({
    mutationFn: () => api.social.publish(publishId!, url),
    onSuccess: () => { setPublishId(null); setUrl(''); void qc.invalidateQueries({ queryKey: ['social-publications'] }); },
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_SOCIAL_PUBLICATION" />;
  return (
    <>
      <PageHeader icon={Wallet} title={t('social.tabs.list')} tabs={<TabLinks items={financeTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'ref', header: t('social.cols.reference'), cell: (r) => r.reference },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.created_at) },
          { key: 'act', header: t('ui.actions'), cell: (r) => r.status !== 'published' && r.status !== 'cancelled'
            ? <Button size="sm" onClick={() => { setPublishId(r.id); setUrl(r.post_url ?? ''); }}>{t('social.publish')}</Button> : '—' },
        ]} />
      <Dialog open={!!publishId} onClose={() => setPublishId(null)} title={t('social.publish')} footer={
        <Button size="sm" loading={publish.isPending} disabled={!url.trim()} onClick={() => publish.mutate()}>{t('common.confirm')}</Button>
      }>
        <Field label={t('social.postUrl')}><input className={inputClass} value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
      </Dialog>
    </>
  );
}

function PaySettings() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['payments', 'settings'], queryFn: api.payments.settings });
  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_PAYMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const s = q.data;
  return (
    <>
      <PageHeader icon={Wallet} title={t('payments.tabs.settings')} tabs={<TabLinks items={financeTabs(t, permissions)} />} />
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('payments.gatewayCurrency')}>{s.gateway_currency}</Prop>
        <Prop label={t('payments.checkoutExpiry')}>{s.checkout_expiry_minutes}</Prop>
        <Prop label={t('payments.featuring')}>{s.featuring_options.map((o) => `${o.days}d · $${o.price_usd}`).join(' · ') || '—'}</Prop>
        <Prop label={t('payments.methods')}>{s.methods.map((m) => `${m.method}: ${m.available ? t('ui.active') : t('ui.inactive')}`).join(' · ') || '—'}</Prop>
      </div>
    </>
  );
}
