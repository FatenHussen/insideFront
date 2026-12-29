import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Wallet } from 'lucide-react';
import { api } from '@/api';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { inputClass } from '@/components/ui/Dialog';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { FinanceTabs } from './shared';
import { PaymentsList } from './PaymentsList';
import { PaymentDetail } from './PaymentDetail';
import { PaymentSettingsPage } from './PaymentSettingsPage';
import { SocialPublications } from './SocialPublications';

/**
 * Finance (D2): `/finance` payments, `/finance/review` Sham Cash receipts to decide,
 * `/finance/payments/:id` one payment, `/finance/transactions`, `/finance/settings`
 * (prices and QR codes), `/finance/social` social publication requests.
 */
export function FinancePage() {
  const splat = useParams()['*'] ?? '';
  const [tab, id] = splat.split('/');
  if (tab === 'payments' && id) return <PaymentDetail id={id} />;
  if (tab === 'review') return <PaymentsList queue />;
  if (tab === 'transactions') return <Transactions />;
  if (tab === 'social') return <SocialPublications />;
  if (tab === 'settings') return <PaymentSettingsPage />;
  return <PaymentsList />;
}

function Transactions() {
  const { t, i18n } = useTranslation();
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const q = useQuery({
    queryKey: ['account-transactions', { page, from, to }],
    queryFn: () => api.payments.transactions({ page, from: from || undefined, to: to || undefined }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D2" flag="INSIDE_FEATURE_PAYMENTS" />;
  return (
    <>
      <PageHeader icon={Wallet} title={t('payments.tabs.transactions')} subtitle={t('payments.transactionsSubtitle')} tabs={<FinanceTabs />} />
      <FilterBar>
        <input type="date" aria-label={t('ui.from')} title={t('ui.from')} className={cn(inputClass, 'h-9 w-auto py-0')} value={from} max={to || undefined}
          onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
        <input type="date" aria-label={t('ui.to')} title={t('ui.to')} className={cn(inputClass, 'h-9 w-auto py-0')} value={to} min={from || undefined}
          onChange={(e) => { setTo(e.target.value); setPage(1); }} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'desc', header: t('payments.item'), cell: (r) => (i18n.language === 'en' ? r.description.en : r.description.ar) || r.type },
          { key: 'usd', header: t('payments.cols.amount'), cell: (r) => <span className="num">{fmtAmount(r.amount_usd, 'USD')}</span> },
          { key: 'col', header: t('payments.collected'), cell: (r) => <span className="num">{fmtAmount(r.amount_collected.amount, r.amount_collected.currency)}</span> },
          { key: 'pay', header: t('payments.cols.payment'), cell: (r) => <Link to={`/finance/payments/${r.payment_id}`} className="text-brand-700 hover:underline">{t('ui.open')}</Link> },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.occurred_at) },
        ]} />
    </>
  );
}
