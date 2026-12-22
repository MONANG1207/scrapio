/// <reference types="jest" />
import {
  canAccessAdminWorkspace,
  canAccessBuyerWorkspace,
  canAccessSellerWorkspace,
  canSubmitMarketplaceActions,
  canViewSensitiveContact,
} from '@/lib/permissions/guards';

describe('Role and privacy guards', () => {
  test('restricts workspace access by role', () => {
    expect(canAccessSellerWorkspace('seller')).toBe(true);
    expect(canAccessSellerWorkspace('buyer')).toBe(false);
    expect(canAccessBuyerWorkspace('buyer')).toBe(true);
    expect(canAccessAdminWorkspace('seller')).toBe(false);
    expect(canAccessAdminWorkspace('operations')).toBe(true);
  });

  test('requires approved business verification for restricted marketplace actions', () => {
    expect(canSubmitMarketplaceActions('not_submitted')).toBe(false);
    expect(canSubmitMarketplaceActions('under_review')).toBe(false);
    expect(canSubmitMarketplaceActions('approved')).toBe(true);
  });

  test('masks sensitive contact until disclosed unless internal staff', () => {
    expect(canViewSensitiveContact({ role: 'buyer', contactDisclosed: false })).toBe(false);
    expect(canViewSensitiveContact({ role: 'buyer', contactDisclosed: true })).toBe(true);
    expect(canViewSensitiveContact({ role: 'operations', contactDisclosed: false })).toBe(true);
  });
});
