import type { BusinessVerificationStatus, UserRole } from '@/types/domain';

export function isInternalStaff(role: UserRole): boolean {
  return role === 'admin' || role === 'operations';
}

export function canAccessSellerWorkspace(role: UserRole): boolean {
  return role === 'seller' || role === 'admin';
}

export function canAccessBuyerWorkspace(role: UserRole): boolean {
  return role === 'buyer' || role === 'admin';
}

export function canAccessAdminWorkspace(role: UserRole): boolean {
  return role === 'admin' || role === 'operations';
}

export function canSubmitMarketplaceActions(
  verificationStatus: BusinessVerificationStatus
): boolean {
  return verificationStatus === 'approved';
}

export function canViewSensitiveContact(params: {
  role: UserRole;
  contactDisclosed: boolean;
}): boolean {
  if (isInternalStaff(params.role)) {
    return true;
  }
  return params.contactDisclosed;
}
