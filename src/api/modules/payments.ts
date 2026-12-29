/** Payments, receipts, account transactions and payment settings, D2 gate (§31). */
import type { Paginated } from '@/domain/types';
import type { DownloadedFile } from '../transport';
import { blob, del, file, formData, get, list, post, put, upload } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

export const PAYMENT_STATUSES = ['pending', 'under_review', 'succeeded', 'failed', 'cancelled', 'expired'] as const;
export const PAYMENT_PURPOSES = ['subscription_new', 'subscription_renewal', 'subscription_upgrade', 'listing_featuring', 'promotion'] as const;
export const PAYMENT_METHODS = ['sham_cash', 'paymera'] as const;
export const PAYMENT_COLLECTIONS = ['manual_transfer', 'gateway'] as const;
export const RECONCILIATION_STATUSES = ['unmatched', 'matched', 'mismatch'] as const;
export const PROMOTION_PLACEMENTS = ['home', 'search'] as const;
export const PROMOTION_TARGETS = ['organization', 'listing'] as const;

/** FR-PAY-04 AC-1: what the payer's receipt shows. */
export interface PaymentReceipt {
  number: string;
  issued_at: string;
  item: { ar: string; en: string };
  price_usd: string;
  discount_usd: string;
  amount_usd: string;
  exchange_rate: string;
  amount_collected: { amount: string; currency: string };
  method: string;
  gateway_reference: string | null;
}

export interface StaffPayment {
  id: string;
  reference: string;
  purpose: string;
  status: string;
  description: { ar: string; en: string };
  /** What is being bought, as ids (package version, listing, promotion target…). */
  subject: Record<string, unknown> | null;
  price: { price: string; discount: string; amount: string; currency: string };
  gateway_amount: { amount: string; currency: string; rate: string; rate_effective_at?: string | null } | null;
  method: string;
  /** `manual_transfer` (Sham Cash by QR code) or `gateway`. */
  collection?: string;
  checkout_url?: string | null;
  /** The transfer receipt the payer uploaded (manual transfer), or null. */
  proof?: { image_url: string; mime_type: string | null; size_bytes: number | null; submitted_at: string; note: string | null } | null;
  review?: { decision: 'approved' | 'rejected'; note: string | null; reviewed_by: string | null; reviewed_at: string | null } | null;
  expires_at?: string;
  paid_at: string | null;
  failure_reason?: string | null;
  fulfilled?: boolean;
  receipt: PaymentReceipt | null;
  created_at: string;
  payer: { id: string; display_name: string | null; phone_masked: string | null } | null;
  organization: { id: string; commercial_name: string } | null;
  gateway_reference?: string | null;
  gateway_amount_received?: string | null;
  failed_at?: string | null;
  reconciliation_status: string;
  reconciled_at?: string | null;
  fulfilled_at?: string | null;
  fulfillment?: { type: string; id: string; summary?: Record<string, unknown> } | null;
  fulfillment_error: string | null;
}

export interface GatewayEvent {
  id: string;
  source: string;
  reported_status: string | null;
  reported_amount: string | null;
  reported_currency: string | null;
  duplicate: boolean;
  outcome: string;
  received_at: string;
}

/** Another payment whose uploaded receipt is the same image (a warning for the reviewer). */
export interface ProofMatch {
  id: string;
  reference: string;
  status: string;
  payer_user_id: string | null;
}

export interface PaymentDetail {
  payment: StaffPayment;
  gateway_events: GatewayEvent[];
  account_transactions: AccountTransaction[];
  proof_matches?: ProofMatch[];
}

export interface AccountTransaction {
  id: string;
  type: string;
  payer_user_id: string | null;
  organization_id: string | null;
  payment_id: string;
  description: { ar: string; en: string };
  amount_usd: string;
  amount_collected: { amount: string; currency: string };
  occurred_at: string;
}

/** An element of `methods` in the settings (§31.7), also returned by the QR routes (§31.8). */
export interface PaymentMethodInfo {
  method: string;
  enabled: boolean;
  available: boolean;
  driver: string;
  collection?: string;
  /** Admin URL of the QR image; its `v` changes when the image is replaced. */
  qr_image_url?: string | null;
  qr_updated_at?: string | null;
}

export interface FeaturingOption { days: number; price_usd: string }

export interface PromotionOption {
  placement: string;
  target_type: string;
  days: number;
  /** The stored daily rate; `price_usd` is rate × days, computed by the server. */
  price_per_day_usd: string;
  price_usd: string;
}

export interface PaymentSettings {
  featuring_options: FeaturingOption[];
  promotion_options?: PromotionOption[];
  promotion_capacity?: { home: number | null; search: number | null };
  gateway_currency: string;
  checkout_expiry_minutes: number;
  manual_proof_window_minutes?: number;
  methods: PaymentMethodInfo[];
}

/**
 * PUT /payments/settings. `featuring_options` is always sent (it may be empty); the promotion
 * keys are left unchanged when omitted. Promotion options take a daily rate (`price_usd` is prohibited).
 */
export interface PaymentSettingsInput {
  featuring_options: { days: number; price_usd: string }[];
  promotion_options?: { placement: string; target_type: string; days: number; price_per_day_usd: string }[];
  promotion_capacity?: { home: number | null; search: number | null };
}

export interface ApproveTransferInput {
  /** In the collection currency; the server defaults to `gateway_amount.amount`. */
  amount_received?: string | null;
  /** The Sham Cash transaction number; becomes `gateway_reference`. */
  transaction_reference?: string | null;
  note?: string | null;
}

export type PaymentListParams = Record<string, string | number | boolean | undefined>;

export interface PaymentsApi {
  list(params?: PaymentListParams): Promise<Paginated<StaffPayment>>;
  get(id: string): Promise<PaymentDetail>;
  exportCsv(params?: PaymentListParams): Promise<DownloadedFile>;
  reconcile(id: string): Promise<StaffPayment>;
  fulfil(id: string): Promise<StaffPayment>;
  /** The transfer receipt image (manual transfer), behind the bearer token. */
  proof(id: string): Promise<Blob>;
  approve(id: string, input: ApproveTransferInput): Promise<StaffPayment>;
  reject(id: string, reason: string): Promise<StaffPayment>;
  transactions(params?: { organization_id?: string; payer_user_id?: string; from?: string; to?: string; page?: number; per_page?: number }): Promise<Paginated<AccountTransaction>>;
  settings(): Promise<PaymentSettings>;
  updateSettings(input: PaymentSettingsInput): Promise<PaymentSettings>;
  /** The QR code payers scan for a manual transfer method. */
  methodQr(method: string): Promise<Blob>;
  replaceMethodQr(method: string, image: File): Promise<PaymentMethodInfo>;
  removeMethodQr(method: string): Promise<PaymentMethodInfo>;
}

const missing = (): never => fail(404, 'NOT_FOUND');

export const paymentsHttp: PaymentsApi = {
  list: (params) => list('/payments', params),
  get: (id) => get(`/payments/${id}`),
  exportCsv: (params) => file('/payments/export', params, 'payments.csv'),
  reconcile: async (id) => (await post<{ payment: StaffPayment }>(`/payments/${id}/reconcile`)).payment,
  fulfil: async (id) => (await post<{ payment: StaffPayment }>(`/payments/${id}/fulfil`)).payment,
  proof: (id) => blob(`/payments/${id}/proof`),
  approve: async (id, input) => (await post<{ payment: StaffPayment }>(`/payments/${id}/approve`, input)).payment,
  reject: async (id, reason) => (await post<{ payment: StaffPayment }>(`/payments/${id}/reject`, { reason })).payment,
  transactions: (params) => list('/account-transactions', params),
  settings: () => get('/payments/settings'),
  updateSettings: (input) => put('/payments/settings', input),
  methodQr: (method) => blob(`/payments/methods/${method}/qr`),
  replaceMethodQr: async (method, image) => (await upload<{ method: PaymentMethodInfo }>('POST', `/payments/methods/${method}/qr`, formData({ image }))).method,
  removeMethodQr: async (method) => (await del<{ method: PaymentMethodInfo }>(`/payments/methods/${method}/qr`)).method,
};

const mockSettings = (): PaymentSettings => ({
  featuring_options: [],
  promotion_options: [],
  promotion_capacity: { home: null, search: null },
  gateway_currency: 'SYP',
  checkout_expiry_minutes: 30,
  manual_proof_window_minutes: 1440,
  methods: [],
});

export const paymentsMock: PaymentsApi = {
  list: (p) => emptyPage(Number(p?.page) || 1, Number(p?.per_page) || 25, 'payments.view'),
  get: async () => { authorize('payments.view'); await delay(); return missing(); },
  exportCsv: async () => { authorize('payments.export'); await delay(); return missing(); },
  reconcile: async () => { authorize('payments.reconcile'); await delay(); return missing(); },
  fulfil: async () => { authorize('payments.reconcile'); await delay(); return missing(); },
  proof: async () => { authorize('payments.view'); await delay(); return missing(); },
  approve: async () => { authorize('payments.reconcile'); await delay(); return missing(); },
  reject: async () => { authorize('payments.reconcile'); await delay(); return missing(); },
  transactions: (p) => emptyPage(p?.page, p?.per_page, 'payments.view'),
  settings: async () => { authorize('payments.view'); await delay(); return mockSettings(); },
  updateSettings: async (input) => {
    authorize('payments.manage'); await delay();
    return { ...mockSettings(), featuring_options: input.featuring_options };
  },
  methodQr: async () => { authorize('payments.view'); await delay(); return missing(); },
  replaceMethodQr: async () => { authorize('payments.manage'); await delay(); return missing(); },
  removeMethodQr: async () => { authorize('payments.manage'); await delay(); return missing(); },
};
