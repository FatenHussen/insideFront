import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/errors';
import type { ListingRevision, StaffListing } from '@/api/modules/moderation';
import { changesOf, formFrom, hasDraft, missingFor, normalizeNumber, problemsOf, workingRevision, type SchemaAttribute } from './draft';

// The real i18n module sets <html dir>, and these tests run without a DOM.
vi.mock('@/i18n', () => ({ default: { exists: () => false, t: (key: string) => key, language: 'ar' } }));

const attribute = (id: string, value_type: SchemaAttribute['value_type'], is_required = false, extra: Partial<SchemaAttribute> = {}): SchemaAttribute => ({
  id, code: id, is_active: true, value_type, options: [],
  pivot: { is_required, is_filterable: false, display_order: 0, validation_overrides: null }, ...extra,
});
const saved = { region_id: 'r', title_ar: 'شقة للبيع', price_amount: '250000.0000', price_currency: 'USD', rooms: 3, attributes: { pool: false } };
const pool = attribute('pool', 'boolean');
const revision = (fields: Partial<ListingRevision>): ListingRevision => ({
  id: 'x', revision_number: 1, status: 'draft', submitted_at: null, decided_at: null, decision_reason_code: null, decision_note: null, payload: {}, images: [], ...fields,
});

describe('normalizeNumber', () => {
  it.each([['120000', '120000'], ['120,000', '120000'], ['١٢٠٬٠٠٠٫٥', '120000.5'], [' 12 ', '12'], ['1,5', '1,5']])('%s → %s', (a, b) => {
    expect(normalizeNumber(a)).toBe(b);
  });
});

describe('changesOf', () => {
  it('sends nothing when nothing changed, whatever the stored number format', () => {
    expect(changesOf(formFrom(saved), saved, [pool])).toEqual({});
  });
  it('leaves an untouched title out so the server can regenerate it', () => {
    expect(changesOf({ ...formFrom(saved), region_id: 'r2' }, saved, [pool])).toEqual({ region_id: 'r2' });
  });
  it('types values, clears nullable fields and never sends null for the others', () => {
    const form = { ...formFrom(saved), rooms: '', floor: '-1', price_amount: '', title_ar: '', attributes: { pool: 'true', area: '٩٠' } };
    expect(changesOf(form, saved, [pool, attribute('area', 'numeric')])).toEqual({ rooms: null, floor: -1, attributes: { pool: true, area: 90 } });
  });
  it('removes values of attributes the type no longer offers', () => {
    expect(changesOf(formFrom(saved), saved, [])).toEqual({ attributes: { pool: null } });
  });
  it('reads the empty attribute map PHP sends as []', () => {
    expect(formFrom({ attributes: [] }).attributes).toEqual({});
  });
});

describe('problemsOf', () => {
  const empty = formFrom({});
  it('asks for the required fields only when completing', () => {
    const required = [attribute('area', 'numeric', true)];
    expect(problemsOf(empty, {}, required, false)).toEqual({});
    expect(Object.keys(problemsOf(empty, {}, required, true))).toEqual(['region_id', 'price_amount', 'price_currency', 'attributes.area']);
  });
  it('accepts an explicit "no" for a required yes/no attribute', () => {
    expect(problemsOf(formFrom(saved), saved, [attribute('pool', 'boolean', true)], true)).toEqual({});
  });
  it('checks ranges, with the type override first', () => {
    const a = attribute('area', 'numeric', false, { numeric_min: '1.0', numeric_max: '100', pivot: { is_required: false, is_filterable: false, display_order: 0, validation_overrides: { numeric_max: 50 } } });
    const form = { ...empty, floor: '201', price_amount: '0', attributes: { area: '60' } };
    expect(problemsOf(form, {}, [a], false)).toEqual({ price_amount: { key: 'price' }, floor: { key: 'range', min: -5, max: 200 }, 'attributes.area': { key: 'range', min: 1, max: 50 } });
  });
  it('says a saved title cannot be cleared', () => {
    expect(problemsOf({ ...formFrom(saved), title_ar: '' }, saved, [pool], false)).toEqual({ title_ar: { key: 'cannotClear' } });
  });
});

describe('revisions', () => {
  it('edits the draft, or else the approved version rather than a later rejected one', () => {
    const approved = revision({ id: 'a', status: 'approved' });
    const rejected = revision({ id: 'b', revision_number: 2, status: 'rejected' });
    const listing = { revisions: [rejected, approved] } as StaffListing;
    expect(workingRevision(listing)?.id).toBe('a');
    expect(hasDraft(listing)).toBe(false);
    expect(workingRevision({ revisions: [revision({ id: 'c', revision_number: 3 }), rejected, approved] } as StaffListing)?.id).toBe('c');
  });
  it('blocks publishing below three photos', () => {
    expect(missingFor(revision({ payload: saved }), [pool])).toEqual(['images']);
  });
});

describe('ApiError', () => {
  it('reads the nested fields of LISTING_INCOMPLETE and keeps rule data', () => {
    const e = ApiError.fromBody(422, { error: { code: 'LISTING_INCOMPLETE', details: { errors: { images: ['x'], 'attributes.a': ['y'] } } } });
    expect(Object.keys(e.fieldErrors)).toEqual(['images', 'attributes.a']);
    const limit = ApiError.fromBody(409, { error: { code: 'LISTING_LIMIT_REACHED', details: { limit: 3 } } });
    expect(limit.details.limit).toBe(3);
    expect(limit.fieldErrors).toEqual({});
  });
});
