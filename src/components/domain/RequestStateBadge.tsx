import { useTranslation } from 'react-i18next';
import type { RequestState } from '@/domain/stateMachines';
import { Badge, type Tone } from '@/components/ui/Badge';

const TONE: Record<RequestState, Tone> = {
  in_review: 'amber', active_searching: 'sky', active_offers_sent: 'brand', active_viewing: 'green',
  rejected: 'red', merged: 'neutral', closed: 'neutral',
};

export function RequestStateBadge({ state }: { state: RequestState }) {
  const { t } = useTranslation();
  return <Badge tone={TONE[state]} dot>{t(`requests.states.${state}`)}</Badge>;
}
