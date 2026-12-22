export type UserRole = 'seller' | 'buyer' | 'admin' | 'operations';

export type SupportedLocale = 'en' | 'hi' | 'gu';

export type BusinessVerificationStatus =
  | 'not_submitted'
  | 'under_review'
  | 'approved'
  | 'rejected'
  | 'more_information_required'
  | 'suspended';

export type ListingStatus =
  | 'draft'
  | 'submitted'
  | 'under_review'
  | 'approved'
  | 'changes_requested'
  | 'rejected'
  | 'matched'
  | 'closed';

export type OfferStatus =
  | 'submitted'
  | 'under_review'
  | 'accepted'
  | 'rejected'
  | 'countered'
  | 'withdrawn'
  | 'expired';

export type TransactionStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'transport_planning'
  | 'pickup_scheduled'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'verification_pending'
  | 'settlement_pending'
  | 'completed'
  | 'cancelled'
  | 'disputed';

export type TransportStatus =
  | 'planning'
  | 'scheduled'
  | 'pickup_in_progress'
  | 'picked_up'
  | 'in_transit'
  | 'delivered'
  | 'delayed'
  | 'cancelled';

export interface ScrapCategory {
  id: string;
  name: string;
  code: string;
  description: string;
  isActive: boolean;
}

export interface BusinessProfile {
  id: string;
  displayName: string;
  legalName: string;
  businessType: 'factory' | 'manufacturer' | 'recycler' | 'processor' | 'industrial_buyer';
  city: string;
  state: string;
  regionLabel: string;
  verificationStatus: BusinessVerificationStatus;
  gstin?: string;
  billingAddress?: string;
  taxProfileReviewState: 'pending_review' | 'reviewed' | 'needs_update';
}

export interface ScrapListing {
  id: string;
  sellerBusinessId: string;
  sellerPublicLabel: string;
  categoryId: string;
  categoryName: string;
  title: string;
  description: string;
  gradeOrCondition: string;
  originalQuantity: number;
  reservedQuantity: number;
  committedQuantity: number;
  remainingQuantity: number;
  unit: 'MT' | 'kg' | 'lot';
  broadLocation: string;
  availabilityWindow: string;
  expiresAt?: string;
  status: ListingStatus;
  photoCount: number;
  createdAt: string;
}

export interface OfferRecord {
  id: string;
  listingId: string;
  listingTitle: string;
  buyerBusinessId: string;
  buyerPublicLabel: string;
  offeredQuantity: number;
  unit: 'MT' | 'kg' | 'lot';
  priceBasis: string;
  offeredPricePerUnit: number;
  currency: 'INR';
  terms: string;
  expiresAt: string;
  createdByRole: 'buyer' | 'seller';
  previousOfferId?: string;
  status: OfferStatus;
  createdAt: string;
}

export interface DealChargeLine {
  id: string;
  chargeType: 'commission' | 'transport' | 'adjustment';
  label: string;
  calculationBasis: string;
  quotedAmount?: number;
  finalAmount?: number;
  payer: 'seller' | 'buyer' | 'pending_policy';
  status: 'inactive_config' | 'pending' | 'invoiced' | 'collected';
}

export interface TransactionRecord {
  id: string;
  referenceCode: string;
  listingId: string;
  materialSummary: string;
  sellerLabel: string;
  buyerLabel: string;
  quantity: number;
  unit: 'MT' | 'kg' | 'lot';
  agreedRatePerUnit: number;
  currency: 'INR';
  status: TransactionStatus;
  transportJobId?: string | null;
  transportStatus?: TransportStatus;
  plannedPickupWindow?: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
  hsnCode?: string;
  taxTreatmentState: 'pending_review' | 'configured';
  invoiceNumber?: string;
  ewayBillNumber?: string;
  weighmentNetWeight?: number;
  weighmentUnit?: string;
  settlementStatus: 'pending' | 'partial' | 'settled';
  charges: DealChargeLine[];
  contactDisclosed: boolean;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  category: 'verification' | 'listing' | 'offer' | 'transaction' | 'transport' | 'account';
  read: boolean;
  createdAt: string;
}

export interface BusinessInvitation {
  id: string;
  email: string;
  role: 'seller' | 'buyer';
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
}
