/**
 * Allowed state transitions, taken from SRS Appendix A.
 * "أي انتقال غير وارد مرفوض من النظام" — any transition not listed is rejected.
 *
 * The UI derives which action buttons to show from these tables, so an
 * illegal action can never be offered. The API remains the final authority.
 */

type Machine<S extends string, A extends string> = Readonly<Record<S, Partial<Record<A, S>>>>;

export function nextState<S extends string, A extends string>(
  machine: Machine<S, A>, from: S, action: A,
): S | null {
  return machine[from][action] ?? null;
}

export function allowedActions<S extends string, A extends string>(
  machine: Machine<S, A>, from: S,
): A[] {
  return Object.keys(machine[from]) as A[];
}

/* ST-01 — Listing (الإعلان) */
export type ListingState =
  | 'draft' | 'in_review' | 'rejected'
  | 'published_visible' | 'published_edit_in_review'
  | 'hidden_awaiting_availability' | 'hidden_subscription_expired' | 'hidden_reported'
  | 'archived';

export type ListingAction =
  | 'submit' | 'approve' | 'reject' | 'resubmit'
  | 'edit' | 'approve_edit' | 'reject_edit'
  | 'availability_timeout' | 'confirm_availability'
  | 'subscription_ended' | 'subscribe'
  | 'hide_by_reviewer' | 'resolve_report'
  | 'mark_sold_or_rented';

export const LISTING_MACHINE: Machine<ListingState, ListingAction> = {
  draft: { submit: 'in_review' },
  in_review: { approve: 'published_visible', reject: 'rejected' },
  rejected: { resubmit: 'in_review' },
  published_visible: {
    edit: 'published_edit_in_review',
    availability_timeout: 'hidden_awaiting_availability',
    subscription_ended: 'hidden_subscription_expired',
    hide_by_reviewer: 'hidden_reported',
    mark_sold_or_rented: 'archived',
  },
  published_edit_in_review: {
    approve_edit: 'published_visible',
    reject_edit: 'published_visible',
    hide_by_reviewer: 'hidden_reported',
    mark_sold_or_rented: 'archived',
  },
  hidden_awaiting_availability: { confirm_availability: 'published_visible', mark_sold_or_rented: 'archived' },
  hidden_subscription_expired: { subscribe: 'published_visible' },
  hidden_reported: { resolve_report: 'published_visible' },
  archived: {},
};

/* ST-02 — Property request (طلب العقار) */
export type RequestState =
  | 'in_review' | 'rejected' | 'merged'
  | 'active_searching' | 'active_offers_sent' | 'active_viewing'
  | 'closed';

export type RequestAction =
  | 'accept_and_assign' | 'reject' | 'merge'
  | 'send_offer' | 'request_viewing' | 'new_offer'
  | 'material_edit' | 'close';

const ACTIVE_COMMON = { material_edit: 'in_review', close: 'closed' } as const;

export const REQUEST_MACHINE: Machine<RequestState, RequestAction> = {
  in_review: { accept_and_assign: 'active_searching', reject: 'rejected', merge: 'merged' },
  active_searching: { send_offer: 'active_offers_sent', ...ACTIVE_COMMON },
  active_offers_sent: { request_viewing: 'active_viewing', send_offer: 'active_offers_sent', ...ACTIVE_COMMON },
  active_viewing: { new_offer: 'active_offers_sent', ...ACTIVE_COMMON },
  rejected: {},
  merged: {},
  closed: {},
};

export const isActiveRequest = (s: RequestState) => s.startsWith('active_');
