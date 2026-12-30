import type { AuditLogEntry } from '@/domain/types';

/**
 * What the audit logs can contain (DASHBOARD_API.md appendix B plus the events the backend
 * records without listing them there). Labels live in i18n/modules/audit.ts; anything new on the
 * server falls back to its raw code until it is added here.
 */
export const EVENT_GROUPS = {
  staffAccess: [
    'staff.login_succeeded', 'staff.login_failed', 'staff.login_rate_limited', 'staff.logout', 'staff.password_changed',
    'staff.mfa_enrollment_started', 'staff.mfa_verification_succeeded', 'staff.mfa_verification_failed',
  ],
  team: [
    'staff.created', 'staff.updated', 'staff.suspended', 'staff.reactivated', 'staff.roles_assigned', 'staff.sessions_revoked', 'staff.mfa_reset',
    'staff.invited', 'staff.invitation_resent', 'staff.invitation_revoked', 'staff.invitation_accepted', 'staff.bootstrap_created',
    'role.created', 'role.updated', 'role.deleted', 'role.permissions_changed', 'role.permissions_seeded',
  ],
  customers: [
    'customer.account_created', 'customer.login_success', 'customer.profile_updated', 'customer.phone_changed', 'customer.phone_revealed',
    'customer.session_revoked', 'customer.suspended', 'customer.reactivated', 'customer.deletion_requested', 'customer.deletion_step_completed',
    'customer.phone_released', 'customer.profile_purged',
    'otp.rate_limit_exceeded', 'otp.verification_locked', 'otp.delivery_unavailable', 'otp.demo_code_issued', 'otp.fixed_code_issued',
  ],
  listings: [
    'listing.review_decided', 'listing.reports_resolved', 'listing.duplicate_decided', 'listing.hidden_by_staff', 'listing.unhidden_by_staff',
    'listing.transferred_to_office', 'listing.original_image_accessed', 'listing.contact_task_resolved', 'listing.settings_updated',
    'listing.created_by_staff', 'listing.draft_updated_by_staff', 'listing.image_added_by_staff', 'listing.image_removed_by_staff', 'listing.published_by_staff',
    'listing.draft_created', 'listing.draft_discarded', 'listing.submitted', 'listing.archived', 'listing.availability_answered',
    'listing.featured', 'listing.featuring_cancelled', 'listing.hidden_to_make_room', 'listing.shown_within_limit',
    'rejection_reason.created', 'rejection_reason.updated',
  ],
  requests: [
    'property_request.accepted', 'property_request.rejected', 'property_request.merged', 'property_request.assigned', 'property_request.note_added',
    'property_request.offers_sent', 'property_request.closed', 'property_request_settings.updated',
  ],
  brokerage: [
    'inquiry.created', 'inquiry.assigned', 'inquiry.auto_assigned', 'inquiry.stage_changed', 'inquiry.seeker_phone_revealed', 'inquiry.owner_phone_revealed',
    'deal.recorded', 'commission.recorded', 'commission.collected', 'commission.adjusted', 'commission.collection_reversed', 'brokerage_report.exported',
    'brokerage_terms.drafted', 'brokerage_terms.updated', 'brokerage_terms.published', 'brokerage_terms.draft_deleted', 'brokerage_terms.accepted',
  ],
  services: [
    'service_request.claimed', 'service_request.assigned', 'service_request.status_changed', 'service_request.rescheduled', 'service_request.note_added',
    'service_request.requester_phone_revealed', 'service_type.created', 'service_type.updated', 'service_type.deleted',
  ],
  offices: [
    'organization.registered', 'organization.profile_updated', 'organization.profile_change_requested', 'organization.profile_change_decided',
    'organization.verification_submitted', 'organization.verification_decided', 'organization.document_uploaded', 'organization.document_replaced',
    'organization.document_accessed', 'organization.suspended', 'organization.reactivated', 'organization.closed_by_account_deletion',
    'organization.document_requirement_created', 'organization.document_requirement_updated',
    'organization.capability_requested', 'organization.capability_submitted', 'organization.capability_decided',
    'organization.capability_document_uploaded', 'organization.capability_document_replaced', 'organization.capability_document_accessed',
  ],
  commerce: [
    'subscription_package.created', 'subscription_package.updated', 'subscription_package_version.drafted', 'subscription_package_version.updated',
    'subscription_package_version.published', 'subscription.trial_claimed', 'subscription.activated_manually', 'subscription.downgrade_scheduled',
    'subscription.downgrade_cancelled', 'special_discount.created', 'special_discount.revoked',
    'promotion.activated_manually', 'promotion.activated_by_payment', 'promotion.cancelled',
  ],
  payments: [
    'payment.succeeded', 'payment.transfer_receipt_submitted', 'payment.transfer_approved', 'payment.transfer_rejected', 'payment.reconciled',
    'payment.fulfilment_failed', 'payment.fulfilment_retried', 'payment.settings_updated', 'payment.method_qr_replaced', 'payment.method_qr_removed',
    'payment.exported',
  ],
  content: [
    'banner.created', 'banner.updated', 'banner.image_replaced', 'banner.deleted', 'app_screen.updated', 'app_screen.image_replaced',
    'content.faq_created', 'content.faq_updated', 'content.faq_deleted', 'content.legal_page_created', 'content.legal_page_updated',
    'content.legal_page_published', 'content.legal_page_deleted',
    'campaign.created', 'campaign.updated', 'campaign.scheduled', 'campaign.cancelled', 'campaign.deleted',
    'social_publication.requested', 'social_publication.scheduled', 'social_publication.published',
  ],
  investments: [
    'investment.review_decided', 'investment.project_draft_created', 'investment.project_draft_updated', 'investment.project_submitted',
    'investment.project_published_as_inside', 'investment.project_deleted', 'investment.project_media_added', 'investment.project_media_removed',
    'investment.project_unit_availability_changed', 'investment.progress_update_submitted', 'investment.progress_update_published',
    'investment.opportunity_draft_created', 'investment.opportunity_draft_updated', 'investment.opportunity_submitted',
    'investment.opportunity_published_as_inside', 'investment.opportunity_closed', 'investment.opportunity_deleted',
    'investment.opportunity_file_added', 'investment.opportunity_file_removed', 'investment.completion_update_submitted',
    'investment.interest_registered', 'investment.interest_updated', 'investment.interest_phone_revealed', 'investment.interests_exported',
    'investment.disclaimer_published',
  ],
  system: [
    'settings.authentication.updated', 'settings.support_contact_updated', 'exchange_rate.created',
    'catalog.created', 'catalog.updated', 'catalog.attribute_mapping_changed', 'audit.exported', 'analytics.exported',
  ],
} as const;
export type EventGroup = keyof typeof EVENT_GROUPS;
export const GROUPS = Object.keys(EVENT_GROUPS) as EventGroup[];

const GROUP_OF = new Map<string, EventGroup>(GROUPS.flatMap((g) => EVENT_GROUPS[g].map((e) => [e, g] as const)));
export const groupOf = (event: string): EventGroup => GROUP_OF.get(event) ?? 'system';

/** i18next splits keys on dots, so event codes are stored with underscores. */
export const eventKey = (event: string) => event.replaceAll('.', '_');

/** Only what deserves a second look is coloured; everything else stays neutral. */
export function toneOf(event: string): 'neutral' | 'amber' | 'red' {
  if (/(failed|rate_limit|locked|unavailable|deleted|suspended|purged)/.test(event)) return 'red';
  if (/(revealed|_accessed|exported|revoked|mfa_reset|permissions_changed|roles_assigned|reversed)/.test(event)) return 'amber';
  return 'neutral';
}

export type ActorKind = 'staff' | 'customer' | 'visitor' | 'system';

/** The API stores PHP class names ("Modules\…\StaffUser") and null when nobody was signed in. */
export function actorKind(type: string | null, event = ''): ActorKind {
  const name = type?.split('\\').pop();
  if (name === 'StaffUser' || name === 'staff_user') return 'staff';
  if (name === 'User' || name === 'customer') return 'customer';
  // A failed sign-in or code request has no account behind it: a person, not the system.
  return /^(staff\.login|otp\.)/.test(event) ? 'visitor' : 'system';
}

const STAFF_CLASS = 'Modules\\Identity\\Infrastructure\\Persistence\\Models\\StaffUser';
const ROLE_CLASS = 'Modules\\AccessControl\\Infrastructure\\Persistence\\Models\\Role';

/** The filter is an exact match, so options carry the stored value. Staff are stored in two forms. */
export const ACTION_TARGETS: { value: string; label: string }[] = [
  { value: STAFF_CLASS, label: 'staff_account' }, { value: 'staff_user', label: 'staff_session' }, { value: ROLE_CLASS, label: 'role' },
  ...[
    'customer', 'listing', 'property_request', 'brokerage_inquiry', 'brokerage_deal', 'brokerage_commission', 'brokerage_terms_version',
    'service_request', 'service_type', 'organization', 'organization_verification_request', 'organization_profile_change', 'organization_document',
    'organization_document_requirement', 'organization_capability_request', 'subscription', 'subscription_package', 'subscription_package_version',
    'special_discount', 'promotion', 'payment', 'payment_settings', 'banner', 'app_screen', 'faq', 'legal_page', 'notification_campaign',
    'social_publication_request', 'investment_project', 'investment_opportunity', 'investment_interest', 'exchange_rate',
  ].map((value) => ({ value, label: value })),
];
export const ACCESS_TARGETS = ['customer', 'investment_interest', 'organization_document', 'organization_capability_document', 'listing_image']
  .map((value) => ({ value, label: value }));
export const ACCESS_FIELDS = ['phone', 'file', 'original'] as const;

/** "Modules\…\StaffUser" and "staff_user" are the same thing to a reader. */
export const targetKey = (type: string) => {
  const name = type.split('\\').pop()!;
  return name === 'StaffUser' ? 'staff_user' : name === 'Role' ? 'role' : name.replaceAll('-', '_');
};

const LINKS: Record<string, { path: string; permission: string }> = {
  staff_user: { path: '/team/staff', permission: 'staff.view' },
  role: { path: '/team/roles', permission: 'roles.view' },
  customer: { path: '/team/customers', permission: 'customers.view' },
  listing: { path: '/listings', permission: 'listings.view' },
  property_request: { path: '/requests/all', permission: 'requests.view_all' },
  brokerage_inquiry: { path: '/inquiries', permission: 'inquiries.view' },
  brokerage_terms_version: { path: '/inquiries/terms', permission: 'brokerage_terms.view' },
  service_request: { path: '/services', permission: 'service_requests.view' },
  organization: { path: '/offices/organizations', permission: 'organizations.view' },
  subscription: { path: '/offices/subscriptions', permission: 'subscriptions.view' },
  subscription_package: { path: '/offices/packages', permission: 'packages.view' },
};
/** The page of the record an entry is about, or null when it has none, was deleted, or is off limits. */
export function targetLink(type: string | null, id: string | null, permissions: readonly string[], event = ''): string | null {
  const link = type ? LINKS[targetKey(type)] : undefined;
  if (!link || !id || /deleted$/.test(event) || !permissions.includes(link.permission)) return null;
  return `${link.path}/${id}`;
}

export interface Change { key: string; before: unknown; after: unknown }

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Bookkeeping that tells a reader nothing. */
const NOISE = new Set(['id', 'updated_at', 'created_at', 'updated_by', 'body_hash']);

/** Fields whose value really differs. Snapshots repeat every field, changed or not. */
export function changesOf({ before_values: before, after_values: after }: Pick<AuditLogEntry, 'before_values' | 'after_values'>): Change[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((key) => !NOISE.has(key) && !same(before[key], after[key]))
    .map((key) => ({ key, before: before[key], after: after[key] }));
}

/** Facts worth a glance in the list: record ids are left to the details. */
export const isTechnical = (key: string) => (/(_id|_ids|_path|_hash)$/.test(key) && !/^(assigned_staff_id|role_ids|permission_ids)$/.test(key));
