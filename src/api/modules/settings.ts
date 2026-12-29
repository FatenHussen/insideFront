/** Catalog administration, authentication settings, exchange rates, support channels, requests inbox settings (§12, §18, §22). */
import type { Paginated } from '@/domain/types';
import { env } from '@/config/env';
import { ApiError } from '../errors';
import { get, list, patch, post, put } from '../transport';
import { authorize, delay, fail, find, hoursAgo, daysAhead, invalid, matches, now, paginate, uuid } from '../mock/kit';
import { CATALOG } from '../mock/seed';

export type CatalogResource = 'regions' | 'neighborhoods' | 'property-types' | 'property-purposes' | 'attributes' | 'attribute-options';

/** `regions.kind`. Governorates come from the reference data; staff create the other three (§12.2). */
export type RegionKind = 'governorate' | 'region' | 'city' | 'district';
export const REGION_KINDS: RegionKind[] = ['governorate', 'region', 'city', 'district'];
export const CREATABLE_REGION_KINDS: Exclude<RegionKind, 'governorate'>[] = ['region', 'city', 'district'];

export type AttributeValueType = 'numeric' | 'text' | 'select' | 'boolean';
export const ATTRIBUTE_VALUE_TYPES: AttributeValueType[] = ['numeric', 'text', 'select', 'boolean'];

export type AttributeDisplayGroup = 'specification' | 'feature' | 'facility';
export const ATTRIBUTE_DISPLAY_GROUPS: AttributeDisplayGroup[] = ['specification', 'feature', 'facility'];

/** One catalog row. Each resource returns a fixed subset of these fields (§12). */
export interface CatalogRecord {
  id: string;
  code: string;
  name_ar?: string;
  name_en?: string;
  label_ar?: string;
  label_en?: string;
  is_active: boolean;
  /** Absent on `attributes`: their order lives on the property-type mapping (§12.4). */
  display_order?: number;
  /** regions */
  parent_id?: string | null;
  kind?: RegionKind;
  /** neighborhoods */
  region_id?: string;
  /** property-types */
  description?: string | null;
  icon_key?: string | null;
  /** attributes */
  value_type?: AttributeValueType;
  display_group?: AttributeDisplayGroup;
  unit?: string | null;
  /** Decimal strings, e.g. "50.000000". */
  numeric_min?: string | null;
  numeric_max?: string | null;
  text_min_length?: number | null;
  text_max_length?: number | null;
  /** attribute-options */
  attribute_definition_id?: string;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

/** GET /admin/catalog/{resource} query (§12.1). Filters that do not belong to the resource are ignored by the API. */
export interface CatalogFilters {
  /** 2–100 characters. */
  search?: string;
  is_active?: boolean;
  parent_id?: string;
  kind?: RegionKind;
  region_id?: string;
  attribute_definition_id?: string;
  page?: number;
  /** ≤ 100 */
  per_page?: number;
}

/** Per-type limits that replace the attribute's own (§12.4). */
export interface AttributeOverrides {
  numeric_min?: number | string | null;
  numeric_max?: number | string | null;
  text_min_length?: number | null;
  text_max_length?: number | null;
}

/** The `pivot` of a mapped attribute. */
export interface AttributeMapping {
  is_required: boolean;
  is_filterable: boolean;
  display_order: number;
  validation_overrides: AttributeOverrides | null;
}

export interface AttributeMappingInput extends Omit<AttributeMapping, 'validation_overrides'> {
  attribute_definition_id: string;
  validation_overrides?: AttributeOverrides | null;
}

/** The form schema of a property type: its active mapped attributes, in `pivot.display_order`. */
export interface PropertyTypeSchema {
  property_type: CatalogRecord;
  attributes: (CatalogRecord & { pivot: AttributeMapping; options: CatalogRecord[] })[];
}

export interface AuthSettings {
  otp_length: number;
  otp_expiration_seconds: number;
  otp_resend_cooldown_seconds: number;
  otp_attempt_limit: number;
  otp_hourly_limit: number;
  otp_daily_limit: number;
  otp_lockout_seconds: number;
  otp_ip_hourly_limit: number;
  otp_device_hourly_limit: number;
  staff_login_attempt_limit: number;
  staff_login_lockout_seconds: number;
  staff_session_inactivity_seconds: number;
  supported_languages: string[];
}

export interface ExchangeRate {
  id: string;
  base_currency: string;
  quote_currency: string;
  /** Exact decimal with ten places, e.g. "3.6725000000". */
  rate: string;
  effective_at: string;
  created_by: string | null;
  reason: string;
  created_at: string;
  updated_at: string;
}

/** A rate in force (GET /api/v1/public/exchange-rates/current): one per stored pair. */
export interface CurrentExchangeRate {
  base_currency: string;
  quote_currency: string;
  rate: string;
  effective_at: string;
}

export interface ExchangeRateInput {
  base_currency: string;
  quote_currency: string;
  rate: string;
  effective_at: string;
  reason: string;
}

export interface SupportContactFields {
  phone: string | null;
  whatsapp: string | null;
  email: string | null;
  hours_ar: string | null;
  hours_en: string | null;
}
export type SupportContactField = keyof SupportContactFields;
export const SUPPORT_CONTACT_FIELDS: SupportContactField[] = ['phone', 'whatsapp', 'email', 'hours_ar', 'hours_en'];

/**
 * «المساعدة والدعم» channels (§18.5). `stored` is what the team saved (null = use the server
 * configuration); `effective` is what the app receives.
 */
export interface SupportContact {
  stored: SupportContactFields;
  effective: SupportContactFields & { whatsapp_url: string | null };
  updated_at: string | null;
}

export interface SettingsApi {
  catalog(resource: CatalogResource, params?: CatalogFilters): Promise<Paginated<CatalogRecord>>;
  createCatalog(resource: CatalogResource, input: Record<string, unknown>): Promise<CatalogRecord>;
  updateCatalog(resource: CatalogResource, id: string, input: Record<string, unknown>): Promise<CatalogRecord>;
  /** Public form schema of an active property type (no admin read route exists for the mapping). */
  propertyTypeSchema(propertyTypeId: string): Promise<PropertyTypeSchema>;
  /** PUT /admin/catalog/property-types/{id}/attributes: upsert one mapping (§12.4). */
  mapPropertyTypeAttribute(propertyTypeId: string, input: AttributeMappingInput): Promise<PropertyTypeSchema>;
  authentication(): Promise<AuthSettings>;
  updateAuthentication(input: Partial<AuthSettings>): Promise<AuthSettings>;
  exchangeRates(params?: { base_currency?: string; quote_currency?: string; page?: number; per_page?: number }): Promise<Paginated<ExchangeRate>>;
  createExchangeRate(input: ExchangeRateInput): Promise<ExchangeRate>;
  /** The rates in force now, from the public API. */
  currentExchangeRates(): Promise<CurrentExchangeRate[]>;
  supportContact(): Promise<SupportContact>;
  /** Partial; null clears a field so the app falls back to the server configuration. */
  updateSupportContact(input: Partial<SupportContactFields>): Promise<SupportContact>;
  requestSettings(): Promise<{ match_budget_margin_percent: number }>;
  updateRequestSettings(match_budget_margin_percent: number): Promise<{ match_budget_margin_percent: number }>;
}

/** GET under the public API root (env.publicBaseUrl), without a token. */
async function publicGet<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.publicBaseUrl}${path}`, { headers: { Accept: 'application/json' }, credentials: 'omit' });
  } catch {
    throw ApiError.network();
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw ApiError.fromBody(res.status, json);
  return (json as { data: T } | null)?.data as T;
}

export const settingsHttp: SettingsApi = {
  catalog: (resource, params) => list(`/catalog/${resource}`, params),
  createCatalog: async (resource, input) => (await post<{ item: CatalogRecord }>(`/catalog/${resource}`, input)).item,
  updateCatalog: async (resource, id, input) => (await patch<{ item: CatalogRecord }>(`/catalog/${resource}/${id}`, input)).item,
  /**
   * Staff read of the mapping (§12.4), inactive attributes and options included. A server that predates
   * that route answers GET with 405 (only PUT exists there); fall back to the public form schema then.
   */
  propertyTypeSchema: async (id) => {
    try {
      return await get<PropertyTypeSchema>(`/catalog/property-types/${id}/attributes`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 405) return publicGet<PropertyTypeSchema>(`/catalog/property-types/${id}/attributes`);
      throw e;
    }
  },
  mapPropertyTypeAttribute: (id, input) => put(`/catalog/property-types/${id}/attributes`, input),
  authentication: () => get('/settings/authentication'),
  updateAuthentication: (input) => patch('/settings/authentication', input),
  exchangeRates: (params) => list('/settings/exchange-rates', params),
  createExchangeRate: async (input) => (await post<{ exchange_rate: ExchangeRate }>('/settings/exchange-rates', input)).exchange_rate,
  currentExchangeRates: async () => (await publicGet<{ rates: CurrentExchangeRate[] }>('/exchange-rates/current')).rates,
  supportContact: () => get('/settings/support-contact'),
  updateSupportContact: (input) => patch('/settings/support-contact', input),
  requestSettings: async () => (await get<{ settings: { match_budget_margin_percent: number } }>('/requests/settings')).settings,
  updateRequestSettings: async (match_budget_margin_percent) => (await put<{ settings: { match_budget_margin_percent: number } }>('/requests/settings', { match_budget_margin_percent })).settings,
};

/* ---------------------------------------------------------------- Mock */

const STAMP = '2026-12-01T09:00:00.000000Z';
const row = (fields: Partial<CatalogRecord> & { id: string; code: string }): CatalogRecord =>
  ({ is_active: true, created_at: STAMP, updated_at: STAMP, ...fields });
const mockId = (n: number) => `00000000-0000-4000-8000-${String(900_000_000_000 + n)}`;

const mockCatalog: Record<CatalogResource, CatalogRecord[]> = {
  regions: CATALOG.regions.map((r, i) => row({ id: r.id, code: r.code, name_ar: r.name_ar, name_en: r.name_en, parent_id: null, kind: 'governorate', display_order: (i + 1) * 10 })),
  neighborhoods: CATALOG.neighborhoods.map((n, i) => row({ id: n.id, code: n.code, name_ar: n.name_ar, name_en: n.name_en, region_id: n.region_id ?? undefined, display_order: (i + 1) * 10 })),
  'property-types': CATALOG['property-types'].map((p, i) => row({ id: p.id, code: p.code, name_ar: p.name_ar, name_en: p.name_en, description: null, icon_key: p.code, display_order: (i + 1) * 10 })),
  'property-purposes': CATALOG['property-purposes'].map((p, i) => row({ id: p.id, code: p.code, name_ar: p.name_ar, name_en: p.name_en, display_order: (i + 1) * 10 })),
  attributes: [
    row({ id: mockId(1), code: 'area', label_ar: 'المساحة', label_en: 'Area', value_type: 'numeric', display_group: 'specification', icon_key: 'area', unit: 'm²', numeric_min: '1.000000', numeric_max: '100000.000000', text_min_length: null, text_max_length: null }),
    row({ id: mockId(2), code: 'finishing', label_ar: 'الإكساء', label_en: 'Finishing', value_type: 'select', display_group: 'specification', icon_key: 'finishing', unit: null, numeric_min: null, numeric_max: null, text_min_length: null, text_max_length: null }),
    row({ id: mockId(3), code: 'has_pool', label_ar: 'مسبح', label_en: 'Pool', value_type: 'boolean', display_group: 'facility', icon_key: 'pool', unit: null, numeric_min: null, numeric_max: null, text_min_length: null, text_max_length: null }),
  ],
  'attribute-options': [
    row({ id: mockId(11), attribute_definition_id: mockId(2), code: 'super_deluxe', label_ar: 'سوبر ديلوكس', label_en: 'Super deluxe', display_order: 10 }),
    row({ id: mockId(12), attribute_definition_id: mockId(2), code: 'deluxe', label_ar: 'ديلوكس', label_en: 'Deluxe', display_order: 20 }),
  ],
};

const mockMappings = new Map<string, (AttributeMapping & { attribute_definition_id: string })[]>();

function mockSchema(propertyTypeId: string): PropertyTypeSchema {
  const type = find(mockCatalog['property-types'], propertyTypeId);
  if (!type.is_active) fail(404, 'NOT_FOUND');
  const attributes = (mockMappings.get(propertyTypeId) ?? [])
    .map(({ attribute_definition_id, ...pivot }) => ({ attribute: find(mockCatalog.attributes, attribute_definition_id), pivot }))
    .filter(({ attribute }) => attribute.is_active)
    .sort((a, b) => a.pivot.display_order - b.pivot.display_order)
    .map(({ attribute, pivot }) => ({
      ...attribute, pivot,
      options: mockCatalog['attribute-options'].filter((o) => o.attribute_definition_id === attribute.id && o.is_active),
    }));
  return structuredClone({ property_type: type, attributes });
}

const SUPPORT_CONFIG: SupportContactFields = { phone: '+963944000000', whatsapp: null, email: 'support@inside.sy', hours_ar: null, hours_en: null };
let mockSupport: { stored: SupportContactFields; updated_at: string | null } = {
  stored: { phone: null, whatsapp: '+963 955 000 000', email: null, hours_ar: 'الفريق متاح من السبت إلى الخميس، من 9 صباحاً حتى 6 مساءً', hours_en: null },
  updated_at: hoursAgo(30),
};

function mockSupportPayload(): SupportContact {
  const effective = Object.fromEntries(SUPPORT_CONTACT_FIELDS.map((f) => [f, mockSupport.stored[f] ?? SUPPORT_CONFIG[f]])) as unknown as SupportContactFields;
  const digits = (effective.whatsapp ?? '').replace(/\D+/g, '');
  return structuredClone({ stored: mockSupport.stored, effective: { ...effective, whatsapp_url: digits ? `https://wa.me/${digits}` : null }, updated_at: mockSupport.updated_at });
}

const mockRates: ExchangeRate[] = [
  { id: mockId(21), base_currency: 'USD', quote_currency: 'SYP', rate: '13500.0000000000', effective_at: daysAhead(3), created_by: null, reason: 'تحديث أسبوعي مجدول', created_at: hoursAgo(2), updated_at: hoursAgo(2) },
  { id: mockId(22), base_currency: 'USD', quote_currency: 'SYP', rate: '13000.0000000000', effective_at: hoursAgo(24 * 5), created_by: null, reason: 'نشرة المصرف المركزي', created_at: hoursAgo(24 * 5), updated_at: hoursAgo(24 * 5) },
  { id: mockId(23), base_currency: 'USD', quote_currency: 'SYP', rate: '12800.0000000000', effective_at: hoursAgo(24 * 20), created_by: null, reason: 'السعر الأول', created_at: hoursAgo(24 * 20), updated_at: hoursAgo(24 * 20) },
];

export const settingsMock: SettingsApi = {
  catalog: async (resource, p = {}) => {
    authorize('catalog.view'); await delay();
    const labels = resource === 'attributes' || resource === 'attribute-options' ? ['label_ar', 'label_en'] : ['name_ar', 'name_en'];
    const keys = ['parent_id', 'kind', 'region_id', 'attribute_definition_id'] as const;
    const rows = mockCatalog[resource]
      .filter((r) => p.is_active === undefined || r.is_active === p.is_active)
      .filter((r) => keys.every((k) => p[k] === undefined || r[k] === p[k]))
      .filter((r) => matches(r, p.search, ['code', ...labels]))
      .sort((a, b) => (a.display_order ?? 0) - (b.display_order ?? 0) || a.code.localeCompare(b.code));
    return paginate(rows, p.page, p.per_page ?? 50);
  },
  createCatalog: async (resource, input) => {
    authorize('catalog.manage'); await delay();
    const code = String(input.code ?? '');
    if (!code) invalid('code', 'The code field is required.');
    if (mockCatalog[resource].some((r) => r.code === code)) invalid('code', 'The code has already been taken.');
    const created = row({ ...(input as Partial<CatalogRecord>), id: uuid(), code, created_at: now(), updated_at: now() });
    mockCatalog[resource].push(created);
    return structuredClone(created);
  },
  updateCatalog: async (resource, id, input) => {
    authorize('catalog.manage'); await delay();
    const target = find(mockCatalog[resource], id);
    Object.assign(target, input, { updated_at: now() });
    return structuredClone(target);
  },
  propertyTypeSchema: async (id) => { await delay(); return mockSchema(id); },
  mapPropertyTypeAttribute: async (id, { attribute_definition_id, ...pivot }) => {
    authorize('catalog.manage'); await delay();
    find(mockCatalog.attributes, attribute_definition_id);
    const list = (mockMappings.get(id) ?? []).filter((m) => m.attribute_definition_id !== attribute_definition_id);
    mockMappings.set(id, [...list, { attribute_definition_id, ...pivot, validation_overrides: pivot.validation_overrides ?? null }]);
    return mockSchema(id);
  },
  authentication: async () => {
    authorize('settings.view'); await delay();
    return {
      otp_length: 6, otp_expiration_seconds: 300, otp_resend_cooldown_seconds: 60, otp_attempt_limit: 5,
      otp_hourly_limit: 3, otp_daily_limit: 10, otp_lockout_seconds: 900, otp_ip_hourly_limit: 30, otp_device_hourly_limit: 10,
      staff_login_attempt_limit: 5, staff_login_lockout_seconds: 900, staff_session_inactivity_seconds: 1800, supported_languages: ['ar', 'en'],
    };
  },
  updateAuthentication: async (input) => ({ ...(await settingsMock.authentication()), ...input }),
  exchangeRates: async (p = {}) => {
    authorize('exchange_rates.view'); await delay();
    const rows = mockRates
      .filter((r) => (!p.base_currency || r.base_currency === p.base_currency.toUpperCase()) && (!p.quote_currency || r.quote_currency === p.quote_currency.toUpperCase()))
      .sort((a, b) => b.effective_at.localeCompare(a.effective_at));
    return paginate(rows, p.page, p.per_page ?? 50);
  },
  createExchangeRate: async (input) => {
    const staff = authorize('exchange_rates.manage'); await delay();
    const base = input.base_currency.toUpperCase();
    const quote = input.quote_currency.toUpperCase();
    if (base === quote) invalid('quote_currency', 'Currency pair members must be different.');
    const effectiveAt = new Date(input.effective_at).toISOString();
    if (mockRates.some((r) => r.base_currency === base && r.quote_currency === quote && r.effective_at === effectiveAt)) {
      invalid('effective_at', 'A rate for this currency pair is already recorded at this effective time.');
    }
    const created: ExchangeRate = {
      id: uuid(), base_currency: base, quote_currency: quote, rate: Number(input.rate).toFixed(10), effective_at: effectiveAt,
      created_by: staff.id, reason: input.reason, created_at: now(), updated_at: now(),
    };
    mockRates.push(created);
    return structuredClone(created);
  },
  currentExchangeRates: async () => {
    await delay(100);
    const at = now();
    const current = new Map<string, ExchangeRate>();
    for (const r of [...mockRates].sort((a, b) => b.effective_at.localeCompare(a.effective_at))) {
      const pair = `${r.base_currency}/${r.quote_currency}`;
      if (r.effective_at <= at && !current.has(pair)) current.set(pair, r);
    }
    return [...current.values()].map(({ base_currency, quote_currency, rate, effective_at }) => ({ base_currency, quote_currency, rate, effective_at }));
  },
  supportContact: async () => { authorize('settings.view'); await delay(); return mockSupportPayload(); },
  updateSupportContact: async (input) => {
    authorize('settings.manage'); await delay();
    const clean = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, typeof v === 'string' && v.trim() ? v.trim() : null]));
    mockSupport = { stored: { ...mockSupport.stored, ...clean }, updated_at: now() };
    return mockSupportPayload();
  },
  requestSettings: async () => { authorize('settings.view'); await delay(); return { match_budget_margin_percent: 10 }; },
  updateRequestSettings: async (n) => { authorize('settings.manage'); await delay(); return { match_budget_margin_percent: n }; },
};
