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

/* ST-02 — Property request (طلب العقار), with the API's status names (DASHBOARD_API.md §22.0) */
export type RequestStatus =
  | 'pending_review' | 'searching' | 'offers_received' | 'viewing'
  | 'closed' | 'rejected';

/**
 * What a staff member can do to a request. The seeker's own moves (asking for a viewing,
 * editing a core criterion, which sends an accepted request back to pending_review) are
 * not staff actions. A merged request ends `closed` with closure.reason = merged.
 */
export type RequestAction = 'accept' | 'reject' | 'merge' | 'assign' | 'send_offers' | 'close';

export const REQUEST_MACHINE: Machine<RequestStatus, RequestAction> = {
  // The API would also close a pending request; the panel offers reject or merge there instead.
  pending_review: { accept: 'searching', reject: 'rejected', merge: 'closed', assign: 'pending_review' },
  searching: { send_offers: 'offers_received', assign: 'searching', close: 'closed' },
  offers_received: { send_offers: 'offers_received', assign: 'offers_received', close: 'closed' },
  viewing: { send_offers: 'viewing', assign: 'viewing', close: 'closed' },
  closed: {},
  rejected: {},
};

export const OPEN_REQUEST_STATUSES: readonly RequestStatus[] = ['pending_review', 'searching', 'offers_received', 'viewing'];
export const REQUEST_STATUSES: readonly RequestStatus[] = [...OPEN_REQUEST_STATUSES, 'closed', 'rejected'];
export const isOpenRequest = (s: RequestStatus) => OPEN_REQUEST_STATUSES.includes(s);
