import { useTranslation } from 'react-i18next';
import type { RequestStatus } from '@/domain/stateMachines';
import { Badge, type Tone } from '@/components/ui/Badge';

const TONE: Record<RequestStatus, Tone> = {
  pending_review: 'amber', searching: 'sky', offers_received: 'brand', viewing: 'green',
  rejected: 'red', closed: 'neutral',
};

export function RequestStateBadge({ status }: { status: RequestStatus }) {
  const { t } = useTranslation();
  return <Badge tone={TONE[status] ?? 'neutral'} dot>{t(`requests.statuses.${status}`, { defaultValue: status })}</Badge>;
}
