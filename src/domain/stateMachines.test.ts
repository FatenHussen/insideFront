import { describe, expect, it } from 'vitest';
import { LISTING_MACHINE, REQUEST_MACHINE, allowedActions, nextState } from './stateMachines';
import { can, canAny } from './rbac';

describe('ST-01 listing machine', () => {
  it('only allows approve/reject from in_review', () => {
    expect(allowedActions(LISTING_MACHINE, 'in_review').sort()).toEqual(['approve', 'reject']);
  });
  it('rejects transitions not in the diagram', () => {
    expect(nextState(LISTING_MACHINE, 'archived', 'approve')).toBeNull();
    expect(nextState(LISTING_MACHINE, 'draft', 'approve')).toBeNull();
  });
});

describe('ST-02 request machine', () => {
  it('accepting moves to searching', () => {
    expect(nextState(REQUEST_MACHINE, 'in_review', 'accept_and_assign')).toBe('active_searching');
  });
  it('a material edit sends an active request back to review', () => {
    expect(nextState(REQUEST_MACHINE, 'active_viewing', 'material_edit')).toBe('in_review');
  });
});

describe('RBAC: permissions from GET /dashboard/capabilities', () => {
  const reviewer = ['listings.review', 'listings.approve', 'listings.reject'];

  it('checks a single permission by its API name', () => {
    expect(can(reviewer, 'listings.approve')).toBe(true);
    expect(can(reviewer, 'sensitive_data.reveal')).toBe(false);
  });
  it('denies everything before capabilities are loaded', () => {
    expect(can(undefined, 'listings.review')).toBe(false);
    expect(canAny(undefined, [])).toBe(false);
  });
  it('canAny opens a section on any one of its permissions', () => {
    expect(canAny(reviewer, ['listing_reports.manage', 'listings.review'])).toBe(true);
    expect(canAny(reviewer, ['requests.view', 'requests.view_all'])).toBe(false);
  });
  it('an empty requirement means any signed-in staff member', () => {
    expect(canAny([], [])).toBe(true);
  });
});
