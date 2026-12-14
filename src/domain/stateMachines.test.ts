import { describe, expect, it } from 'vitest';
import { LISTING_MACHINE, REQUEST_MACHINE, allowedActions, nextState } from './stateMachines';
import { can } from './rbac';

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

describe('RBAC §3.9', () => {
  it('reviewer cannot reveal phones; follow-up and support can', () => {
    expect(can('reviewer', 'pii.phone.reveal')).toBe(false);
    expect(can('followup', 'pii.phone.reveal')).toBe(true);
    expect(can('support', 'pii.phone.reveal')).toBe(true);
  });
  it('only admin assigns requests and sees KPIs', () => {
    expect(can('followup', 'requests.assign')).toBe(false);
    expect(can('admin', 'requests.assign')).toBe(true);
    expect(can('sales', 'kpis.view')).toBe(false);
  });
});
