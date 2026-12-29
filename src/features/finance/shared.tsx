import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { ApiError } from '@/api/errors';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { TabLinks } from '@/components/ui/Tabs';
import { Badge, type Tone } from '@/components/ui/Badge';

/** Payments waiting for a staff decision on their transfer receipt (§31.9). */
export const REVIEW_STATUS = 'under_review';

const STATUS_TONES: Record<string, Tone> = {
  pending: 'amber', under_review: 'sky', succeeded: 'green', failed: 'red', cancelled: 'neutral', expired: 'neutral',
};

export function PaymentStatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONES[status] ?? 'neutral'} dot>{t(`payments.status.${status}`, { defaultValue: status })}</Badge>;
}

const RECONCILIATION_TONES: Record<string, Tone> = { unmatched: 'neutral', matched: 'green', mismatch: 'red' };

export function ReconciliationBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={RECONCILIATION_TONES[status] ?? 'neutral'}>{t(`payments.reconciliationStatus.${status}`, { defaultValue: status })}</Badge>;
}

/** The 422 message of exactly `field` (not of its nested entries). */
export function fieldOnly(error: unknown, field: string): string | undefined {
  return error instanceof ApiError ? error.field(field) : undefined;
}

/** Tabs of the finance section; the review tab carries the number of receipts waiting. */
export function FinanceTabs() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const canView = can(permissions, 'payments.view');
  const waiting = useQuery({
    queryKey: ['payments', 'review-count'],
    queryFn: () => api.payments.list({ status: REVIEW_STATUS, per_page: 1 }),
    enabled: canView,
    staleTime: 30_000,
  });
  const count = waiting.data?.meta.total;
  return (
    <TabLinks items={[
      ...(canView ? [
        { to: '/finance', label: t('payments.tabs.payments'), end: true },
        { to: '/finance/review', label: t('payments.tabs.review'), count: count ? count : undefined },
        { to: '/finance/transactions', label: t('payments.tabs.transactions') },
        { to: '/finance/settings', label: t('payments.tabs.settings') },
      ] : []),
      ...(can(permissions, 'social_publications.manage') ? [{ to: '/finance/social', label: t('social.tabs.list') }] : []),
    ]} />
  );
}
