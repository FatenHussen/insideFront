import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { api } from '@/api';
import {
  PAYMENT_COLLECTIONS, PAYMENT_METHODS, PAYMENT_PURPOSES, PAYMENT_STATUSES, RECONCILIATION_STATUSES, type StaffPayment,
} from '@/api/modules/payments';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ExportButton } from '@/components/ui/ExportButton';
import { inputClass } from '@/components/ui/Dialog';
import { PersonName } from '@/components/domain/PersonName';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { FinanceTabs, PaymentStatusBadge, REVIEW_STATUS } from './shared';

/**
 * All payments (FR-ADM-13 / UC-49), or with `queue` the Sham Cash transfers whose receipt
 * waits for a decision (status `under_review`, oldest decision first is up to the reviewer).
 */
export function PaymentsList({ queue = false }: { queue?: boolean }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [collection, setCollection] = useState('');
  const [method, setMethod] = useState('');
  const [purpose, setPurpose] = useState('');
  const [reconciliation, setReconciliation] = useState('');
  const [attention, setAttention] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const filters = {
    status: queue ? REVIEW_STATUS : status || undefined,
    collection: collection || undefined,
    method: method || undefined,
    purpose: purpose || undefined,
    reconciliation_status: reconciliation || undefined,
    needs_attention: attention === '1' ? true : undefined,
    search: search.trim().length >= 2 ? search.trim() : undefined,
    from: from || undefined,
    to: to || undefined,
  };
  const q = useQuery({
    queryKey: ['payments', 'list', { page, ...filters }],
    queryFn: () => api.payments.list({ page, ...filters }),
    placeholderData: keepPreviousData,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };
  const label = (group: string, value: string) => t(`payments.${group}.${value}`, { defaultValue: value });
  const options = (group: string, values: readonly string[]) => values.map((v) => ({ value: v, label: label(group, v) }));

  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_PAYMENTS" />;

  const columns: Column<StaffPayment>[] = [
    { key: 'ref', header: t('payments.cols.reference'), cell: (r) => <bdi className="num font-medium">{r.reference}</bdi> },
    {
      key: 'payer', header: t('payments.cols.payer'), cell: (r) => (
        <div className="min-w-0">
          {r.payer ? <PersonName name={r.payer.display_name} role="customer" phoneMasked={r.payer.phone_masked} /> : <span className="text-ink-500">{t('payments.deletedPayer')}</span>}
          {r.organization && <div className="truncate text-xs text-ink-500"><bdi>{r.organization.commercial_name}</bdi></div>}
        </div>
      ),
    },
    {
      key: 'purpose', header: t('payments.cols.purpose'), cell: (r) => (
        <div className="min-w-0 max-w-64">
          <div>{label('purpose', r.purpose)}</div>
          <div className="truncate text-xs text-ink-500">{i18n.language === 'en' ? r.description.en : r.description.ar}</div>
        </div>
      ),
    },
    { key: 'amount', header: t('payments.cols.amount'), cell: (r) => <span className="num">{fmtAmount(r.price.amount, r.price.currency)}</span> },
    {
      key: 'collected', header: t('payments.cols.collected'), className: 'hidden lg:table-cell',
      cell: (r) => r.gateway_amount ? <span className="num">{fmtAmount(r.gateway_amount.amount, r.gateway_amount.currency)}</span> : '—',
    },
    { key: 'method', header: t('payments.method'), className: 'hidden md:table-cell', cell: (r) => label('methods', r.method) },
    { key: 'status', header: t('ui.status'), cell: (r) => <PaymentStatusBadge status={r.status} /> },
    queue
      ? { key: 'proof', header: t('payments.cols.proofAt'), cell: (r) => (r.proof ? fmtDateTime(r.proof.submitted_at) : '—') }
      : { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.created_at) },
  ];

  return (
    <>
      <PageHeader icon={Wallet} title={queue ? t('payments.tabs.review') : t('nav.finance')}
        subtitle={queue ? t('payments.reviewSubtitle') : t('payments.subtitle')} tabs={<FinanceTabs />}
        actions={!queue && can(permissions, 'payments.export') ? <ExportButton run={() => api.payments.exportCsv(filters)} /> : undefined} />
      <FilterBar>
        <SearchInput value={search} onChange={reset(setSearch)} placeholder={t('payments.searchHint')} />
        {!queue && <FilterSelect label={t('ui.status')} value={status} onChange={reset(setStatus)} options={options('status', PAYMENT_STATUSES)} />}
        {!queue && <FilterSelect label={t('payments.collection')} value={collection} onChange={reset(setCollection)} options={options('collections', PAYMENT_COLLECTIONS)} />}
        <FilterSelect label={t('payments.method')} value={method} onChange={reset(setMethod)} options={options('methods', PAYMENT_METHODS)} />
        <FilterSelect label={t('payments.cols.purpose')} value={purpose} onChange={reset(setPurpose)} options={options('purpose', PAYMENT_PURPOSES)} />
        {!queue && (
          <>
            <FilterSelect label={t('payments.reconciliation')} value={reconciliation} onChange={reset(setReconciliation)} options={options('reconciliationStatus', RECONCILIATION_STATUSES)} />
            <FilterSelect label={t('payments.needsAttention')} value={attention} onChange={reset(setAttention)}
              allLabel={t('payments.allPayments')} options={[{ value: '1', label: t('payments.needsAttention') }]} />
            <input type="date" aria-label={t('ui.from')} title={t('ui.from')} className={cn(inputClass, 'h-9 w-auto py-0')} value={from} max={to || undefined}
              onChange={(e) => reset(setFrom)(e.target.value)} />
            <input type="date" aria-label={t('ui.to')} title={t('ui.to')} className={cn(inputClass, 'h-9 w-auto py-0')} value={to} min={from || undefined}
              onChange={(e) => reset(setTo)(e.target.value)} />
          </>
        )}
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/finance/payments/${r.id}`)}
        empty={queue ? t('payments.reviewEmpty') : t('ui.noResults')} emptyHint={queue ? undefined : t('ui.noResultsHint')} columns={columns} />
    </>
  );
}
