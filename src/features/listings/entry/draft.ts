import type { AttributeValue, ListingDraftPatch } from '@/api/modules/listingEntry';
import type { ListingRevision, StaffListing } from '@/api/modules/moderation';
import type { PropertyTypeSchema } from '@/api/modules/settings';

/** Form state and rules of the «إضافة عقار» wizard (§21.10). The server enforces the same limits. */

export const MIN_IMAGES = 3;
export const MAX_IMAGES = 20;

export type SchemaAttribute = PropertyTypeSchema['attributes'][number];

const TEXTS = ['region_id', 'neighborhood_id', 'title_ar', 'title_en', 'description', 'address_line', 'price_currency', 'furnishing'] as const;
const NUMBERS = ['price_amount', 'rooms', 'floor', 'bathrooms', 'area_sqm'] as const;
/** Once saved, the API has no way to empty these (they are not nullable). */
const NOT_CLEARABLE = ['region_id', 'title_ar', 'price_amount', 'price_currency'] as const;
const REQUIRED = ['region_id', 'price_amount', 'price_currency'] as const;
const INT_RANGE = { rooms: [0, 99], floor: [-5, 200], bathrooms: [0, 50], area_sqm: [1, 1_000_000] } as const;
export const TEXT_MAX = { title_ar: 200, title_en: 200, description: 5000, address_line: 500 } as const;

export type DetailField = (typeof TEXTS)[number] | (typeof NUMBERS)[number];
/** Every value as typed; attributes by definition id, yes/no as "true"/"false". */
export type DetailsForm = Record<DetailField, string> & { attributes: Record<string, string> };

/** A message key under `listingEntry.invalid`, with its values. */
export interface Problem { key: 'required' | 'cannotClear' | 'integer' | 'number' | 'range' | 'min' | 'max' | 'price' | 'length'; min?: number; max?: number }
export type Problems = Record<string, Problem>;

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));

/** The draft being edited; without one, the version the API will copy into a new draft (the approved one, else the newest). */
export function workingRevision(listing: StaffListing): ListingRevision | undefined {
  const revisions = [...(listing.revisions ?? [])].sort((a, b) => b.revision_number - a.revision_number);
  return revisions.find((r) => r.status === 'draft') ?? revisions.find((r) => r.status === 'approved') ?? revisions[0];
}
export const hasDraft = (listing: StaffListing) => (listing.revisions ?? []).some((r) => r.status === 'draft');
export const sortedImages = (r: ListingRevision | undefined) => [...(r?.images ?? [])].sort((a, b) => a.display_order - b.display_order);

/** Saved attribute values; PHP sends an empty map as `[]`. */
export const attributesOf = (payload: Record<string, unknown>): Record<string, unknown> => (isRecord(payload.attributes) ? payload.attributes : {});

/**
 * A number as staff type it → a plain decimal: Arabic digits and separators, and grouping
 * commas ("120,000"). A comma that is not grouping is left in, so validation rejects it.
 */
export function normalizeNumber(input: string): string {
  const s = input.trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))
    .replace(/٫/g, '.').replace(/٬/g, ',');
  return /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) ? s.replace(/,/g, '') : s;
}

/** "250000.0000" → "250000". */
const trimZeros = (s: string) => (/^-?\d+\.\d+$/.test(s) ? s.replace(/\.?0+$/, '') : s);

export function formFrom(payload: Record<string, unknown>): DetailsForm {
  const form = { attributes: Object.fromEntries(Object.entries(attributesOf(payload)).map(([id, v]) => [id, text(v)])) } as DetailsForm;
  for (const f of TEXTS) form[f] = text(payload[f]);
  for (const f of NUMBERS) form[f] = trimZeros(text(payload[f]));
  return form;
}

const valueOf = (type: string | undefined, raw: string): AttributeValue => {
  if (raw.trim() === '') return null;
  if (type === 'numeric') return Number(normalizeNumber(raw));
  if (type === 'boolean') return raw === 'true';
  return raw.trim();
};

/**
 * Only what changed since `payload` was saved. An untouched title is left out on purpose: the
 * API regenerates a title it wrote itself when the type, purpose or place changes. Values of
 * attributes no longer offered for the type are removed, since they would block publishing.
 */
export function changesOf(form: DetailsForm, payload: Record<string, unknown>, attributes: readonly SchemaAttribute[]): ListingDraftPatch {
  const saved = formFrom(payload);
  const patch: Record<string, unknown> = {};
  for (const f of TEXTS) if (form[f].trim() !== saved[f]) patch[f] = form[f].trim() || null;
  for (const f of NUMBERS) {
    const value = normalizeNumber(form[f]);
    if (value !== saved[f]) patch[f] = value === '' ? null : f === 'price_amount' ? value : Number(value);
  }
  for (const f of NOT_CLEARABLE) if (patch[f] === null) delete patch[f];

  const changed: Record<string, AttributeValue> = {};
  for (const a of attributes) {
    const raw = form.attributes[a.id] ?? '';
    if (raw.trim() !== (saved.attributes[a.id] ?? '')) changed[a.id] = valueOf(a.value_type, raw);
  }
  for (const id of Object.keys(saved.attributes)) if (!attributes.some((a) => a.id === id)) changed[id] = null;
  if (Object.keys(changed).length) patch.attributes = changed;
  return patch as ListingDraftPatch;
}

/** The type's own limit when it overrides the attribute's (§12.4). */
export function limitsOf(a: SchemaAttribute) {
  const o = a.pivot.validation_overrides ?? {};
  const num = (v: unknown) => (v === null || v === undefined || v === '' ? undefined : Number(v));
  return {
    min: num(o.numeric_min ?? a.numeric_min), max: num(o.numeric_max ?? a.numeric_max),
    minLength: num(o.text_min_length ?? a.text_min_length), maxLength: num(o.text_max_length ?? a.text_max_length) ?? 500,
  };
}

function bounds(n: number, min?: number, max?: number): Problem | null {
  if ((min === undefined || n >= min) && (max === undefined || n <= max)) return null;
  return min !== undefined && max !== undefined ? { key: 'range', min, max } : min !== undefined ? { key: 'min', min } : { key: 'max', max };
}

function attributeProblem(a: SchemaAttribute, raw: string): Problem | null {
  const { min, max, minLength = 0, maxLength } = limitsOf(a);
  if (a.value_type === 'numeric') {
    const s = normalizeNumber(raw);
    return /^-?\d+(\.\d+)?$/.test(s) ? bounds(Number(s), min, max) : { key: 'number' };
  }
  if (a.value_type === 'text') {
    const n = [...raw.trim()].length;
    return n < minLength || n > maxLength ? { key: 'length', min: minLength, max: maxLength } : null;
  }
  return null;
}

/** Problems by field (`attributes.<id>` for attributes). `complete` also asks for everything publishing needs. */
export function problemsOf(form: DetailsForm, payload: Record<string, unknown>, attributes: readonly SchemaAttribute[], complete: boolean): Problems {
  const saved = formFrom(payload);
  const out: Problems = {};
  for (const f of NOT_CLEARABLE) if (!form[f].trim() && saved[f]) out[f] = { key: 'cannotClear' };
  if (complete) for (const f of REQUIRED) if (!form[f].trim()) out[f] = { key: 'required' };

  const price = normalizeNumber(form.price_amount);
  if (price && !(/^\d{1,16}(\.\d{1,4})?$/.test(price) && Number(price) > 0)) out.price_amount = { key: 'price' };
  for (const [f, [min, max]] of Object.entries(INT_RANGE) as [keyof typeof INT_RANGE, readonly [number, number]][]) {
    const s = normalizeNumber(form[f]);
    if (!s) continue;
    const problem = /^-?\d+$/.test(s) ? bounds(Number(s), min, max) : { key: 'integer' as const };
    if (problem) out[f] = problem;
  }
  for (const [f, max] of Object.entries(TEXT_MAX) as [keyof typeof TEXT_MAX, number][]) {
    const n = [...form[f].trim()].length;
    const min = f.startsWith('title') ? 3 : 0;
    if (n && (n < min || n > max)) out[f] = { key: 'length', min, max };
  }
  for (const a of attributes) {
    const raw = form.attributes[a.id] ?? '';
    const problem = raw.trim() ? attributeProblem(a, raw) : complete && a.pivot.is_required ? { key: 'required' as const } : null;
    if (problem) out[`attributes.${a.id}`] = problem;
  }
  return out;
}

export type Step = 'publisher' | 'details' | 'images' | 'review';
export const STEPS: Step[] = ['publisher', 'details', 'images', 'review'];

/** The step that fixes a field named by LISTING_INCOMPLETE. */
export const stepOf = (field: string): Step =>
  field === 'images' || field.startsWith('image') ? 'images' : field === 'property_type_id' || field === 'purpose_id' ? 'publisher' : 'details';

/** Fields that still block publishing a saved revision. */
export function missingFor(revision: ListingRevision, attributes: readonly SchemaAttribute[]): string[] {
  const missing = Object.keys(problemsOf(formFrom(revision.payload), revision.payload, attributes, true));
  if (revision.images.length < MIN_IMAGES || revision.images.length > MAX_IMAGES) missing.push('images');
  return missing;
}
