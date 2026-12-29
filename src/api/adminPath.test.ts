import { describe, expect, it } from 'vitest';
import { adminPath } from './adminPath';

describe('adminPath', () => {
  it('re-roots an absolute API URL on the admin root', () => {
    expect(adminPath('https://api.insidesy.com/api/v1/admin/organizations/0a1b/logo')).toBe('/organizations/0a1b/logo');
  });

  it('accepts a relative URL and keeps the query string', () => {
    expect(adminPath('/api/v1/admin/organizations/0a1b/cover?v=2')).toBe('/organizations/0a1b/cover?v=2');
  });

  it('refuses URLs outside the admin API', () => {
    expect(adminPath('https://api.insidesy.com/api/v1/public/organizations/0a1b/logo')).toBeNull();
    expect(adminPath('https://elsewhere.example/steal')).toBeNull();
    expect(adminPath('https://api.insidesy.com/api/v1/administrator/x')).toBeNull();
  });
});
