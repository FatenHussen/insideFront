import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { fmtAmount } from '@/lib/format';
import { cn } from '@/lib/cn';

export function PackagesTab() {
  const id = useParams()['*'] ?? '';
  if (id) return <PackageDetail id={id} />;
  return <PackageIndex />;
}

function PackageIndex() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['packages', page],
    queryFn: () => api.commerce.packages({ page }),
    placeholderData: keepPreviousData,
  });
  return (
    <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/offices/packages/${r.id}`)} empty={t('ui.noResults')}
      columns={[
        { key: 'code', header: t('commerce.cols.code'), cell: (r) => r.code },
        { key: 'name', header: t('commerce.cols.name'), cell: (r) => i18n.language === 'en' ? r.name_en : r.name_ar },
        { key: 'active', header: t('ui.status'), cell: (r) => <Badge tone={r.is_active ? 'green' : 'neutral'}>{r.is_active ? t('ui.active') : t('ui.inactive')}</Badge> },
      ]} />
  );
}

function PackageDetail({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const q = useQuery({ queryKey: ['packages', id], queryFn: () => api.commerce.package(id) });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const pkg = q.data;
  return (
    <>
      <div className={cn('border-b border-line py-4', GUTTER)}>
        <h2 className="text-lg font-semibold">{i18n.language === 'en' ? pkg.name_en : pkg.name_ar}</h2>
        <p className="text-[13px] text-ink-500">{pkg.code}</p>
      </div>
      <ul className={cn('divide-y divide-line', GUTTER)}>
        {(pkg.versions ?? []).map((v) => (
          <li key={v.id} className="py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-medium">{i18n.language === 'en' ? v.name_en : v.name_ar} · v{v.version_number}</span>
              <Badge>{v.status}</Badge>
            </div>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <Prop label={t('commerce.price')}>{fmtAmount(v.price_amount, v.price_currency)}</Prop>
              <Prop label={t('commerce.duration')}>{v.duration_days}</Prop>
              <Prop label={t('commerce.listingLimit')}>{v.listing_limit}</Prop>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
