import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { useSession } from '@/features/auth/sessionStore';

const sum = (...keys: (number | undefined)[]) => {
  const values = keys.filter((n): n is number => n !== undefined);
  return values.length ? values.reduce((a, b) => a + b, 0) : undefined;
};

/**
 * Sidebar badge counts by nav item key, from GET /notifications/counters (§26).
 * A missing key means the staff member cannot read that counter, never zero.
 */
export function useNavCounters(): Partial<Record<string, number>> {
  const token = useSession((s) => s.token);
  const q = useQuery({
    queryKey: ['notifications', 'counters'],
    queryFn: api.notifications.counters,
    enabled: !!token,
    refetchInterval: 30_000,
  });
  const c = q.data ?? {};
  return {
    review: sum(c.reviews_pending, c.duplicates_pending, c.reports_pending, c.office_verifications_pending),
    listings: c.listing_contact_tasks,
    requests: sum(c.property_requests_pending_review, c.property_requests_new_responses, c.property_requests_no_response),
    inquiries: sum(c.inquiries_unassigned, c.inquiries_assigned_open),
    services: sum(c.service_requests_unassigned, c.service_requests_assigned_open),
    investment: sum(c.investment_reviews_pending, c.capability_requests_pending),
  };
}
