import type {
  AppNotification,
  BusinessInvitation,
  BusinessProfile,
  OfferRecord,
  ScrapCategory,
  ScrapListing,
  TransactionRecord,
} from '@/types/domain';

// DEVELOPMENT-ONLY SAMPLE DATA.
// Used exclusively in __DEV__ preview mode when Supabase credentials are not configured.
// Do not ship or claim sample figures as production metrics.

export const DEV_CATEGORIES: ScrapCategory[] = [
  {
    id: 'cat-ferrous',
    name: 'Ferrous Metals (MS Turning / Heavy Melting)',
    code: 'FERROUS',
    description: 'Iron, mild steel offcuts, cast iron boring and industrial HMS.',
    isActive: true,
  },
  {
    id: 'cat-nonferrous',
    name: 'Non-Ferrous Metals (Aluminium / Copper / Brass)',
    code: 'NON_FERROUS',
    description: 'Extrusion scrap, copper busbar offcuts, brass turnings.',
    isActive: true,
  },
  {
    id: 'cat-plastic',
    name: 'Industrial Plastic Scrap (HDPE / PP / ABS)',
    code: 'PLASTIC',
    description: 'Injection-molding runners, purgings, and regrind.',
    isActive: true,
  },
  {
    id: 'cat-ewaste',
    name: 'Industrial Electrical & Equipment Scrap',
    code: 'IND_ELEC',
    description: 'Decommissioned industrial panels, cables, and machinery parts.',
    isActive: true,
  },
  {
    id: 'cat-packaging',
    name: 'Recoverable Industrial Packaging',
    code: 'PACKAGING',
    description: 'Baled industrial kraft cartons, pallets, and clean IBC drums.',
    isActive: true,
  },
];

export const DEV_BUSINESSES: Record<'seller' | 'buyer', BusinessProfile> = {
  seller: {
    id: 'biz-dev-seller-01',
    displayName: 'Dev Sample Precision Stamping Unit',
    legalName: 'Sample Precision Stamping Pvt. Ltd. (Dev Fixture)',
    businessType: 'factory',
    city: 'Rajkot',
    state: 'Gujarat',
    regionLabel: 'Rajkot Industrial Estate, Gujarat',
    verificationStatus: 'approved',
    gstin: '24AAAAA0000A1Z5',
    billingAddress: 'Plot 14, Sample Industrial Area, Rajkot, Gujarat',
    taxProfileReviewState: 'pending_review',
  },
  buyer: {
    id: 'biz-dev-buyer-01',
    displayName: 'Dev Sample Induction Melting & Recycling',
    legalName: 'Sample Induction Melting LLP (Dev Fixture)',
    businessType: 'recycler',
    city: 'Ahmedabad',
    state: 'Gujarat',
    regionLabel: 'Changodar Industrial Belt, Gujarat',
    verificationStatus: 'approved',
    gstin: '24BBBBB0000B1Z5',
    billingAddress: 'Survey 82, Sample GIDC, Ahmedabad, Gujarat',
    taxProfileReviewState: 'pending_review',
  },
};

export const DEV_LISTINGS: ScrapListing[] = [
  {
    id: 'lst-dev-01',
    sellerBusinessId: 'biz-dev-seller-01',
    sellerPublicLabel: 'Verified Stamping Factory #S-104 (Contact Masked)',
    categoryId: 'cat-ferrous',
    categoryName: 'Ferrous Metals (MS Turning / Heavy Melting)',
    title: 'CRCA Sheet Punching Offcuts — Segregated Lot',
    description:
      'Clean cold-rolled sheet punching offcuts from press shop. Low oil residue, stored under shed.',
    gradeOrCondition: 'Dry, segregated CRCA bundle',
    originalQuantity: 18,
    reservedQuantity: 6,
    committedQuantity: 0,
    remainingQuantity: 12,
    unit: 'MT',
    broadLocation: 'Rajkot Region, Gujarat',
    availabilityWindow: 'Mon–Sat, 09:00–17:00 IST',
    expiresAt: '2026-12-30T18:00:00Z',
    status: 'approved',
    photoCount: 3,
    createdAt: '2026-12-20T09:30:00Z',
  },
  {
    id: 'lst-dev-02',
    sellerBusinessId: 'biz-dev-seller-01',
    sellerPublicLabel: 'Verified Stamping Factory #S-104 (Contact Masked)',
    categoryId: 'cat-nonferrous',
    categoryName: 'Non-Ferrous Metals (Aluminium / Copper / Brass)',
    title: '6063 Aluminium Extrusion Offcuts',
    description: 'Uncoated clean aluminium extrusion ends from CNC machining line.',
    gradeOrCondition: 'Clean bare 6063 alloy',
    originalQuantity: 4500,
    reservedQuantity: 0,
    committedQuantity: 0,
    remainingQuantity: 4500,
    unit: 'kg',
    broadLocation: 'Rajkot Region, Gujarat',
    availabilityWindow: 'Immediate loading dock access',
    expiresAt: '2026-12-29T18:00:00Z',
    status: 'under_review',
    photoCount: 2,
    createdAt: '2026-12-21T11:15:00Z',
  },
];

export const DEV_OFFERS: OfferRecord[] = [
  {
    id: 'off-dev-01',
    listingId: 'lst-dev-01',
    listingTitle: 'CRCA Sheet Punching Offcuts — Segregated Lot',
    buyerBusinessId: 'biz-dev-buyer-01',
    buyerPublicLabel: 'Verified Industrial Recycler #B-209 (Contact Masked)',
    offeredQuantity: 6,
    unit: 'MT',
    priceBasis: 'Ex-Factory (SCRAPIO-Coordinated Pickup)',
    offeredPricePerUnit: 34500,
    currency: 'INR',
    terms: 'Subject to weighbridge slip at loading. Standard B2B documentation.',
    expiresAt: '2026-12-25T18:00:00Z',
    createdByRole: 'buyer',
    status: 'submitted',
    createdAt: '2026-12-21T14:20:00Z',
  },
];

export const DEV_TRANSACTIONS: TransactionRecord[] = [
  {
    id: 'txn-dev-01',
    referenceCode: 'SCR-DEV-2026-001',
    listingId: 'lst-dev-01',
    materialSummary: 'CRCA Sheet Punching Offcuts (Partial Lot)',
    sellerLabel: 'Sample Precision Stamping Pvt. Ltd.',
    buyerLabel: 'Sample Induction Melting LLP',
    quantity: 6,
    unit: 'MT',
    agreedRatePerUnit: 34500,
    currency: 'INR',
    status: 'transport_planning',
    transportStatus: 'planning',
    plannedPickupWindow: '2026-12-24 10:00 IST (Proposed)',
    hsnCode: '7204 (Pending Tax Review)',
    taxTreatmentState: 'pending_review',
    settlementStatus: 'pending',
    contactDisclosed: false,
    updatedAt: '2026-12-22T08:00:00Z',
    charges: [
      {
        id: 'chg-1',
        chargeType: 'commission',
        label: 'SCRAPIO Service Fee / Commission',
        calculationBasis: 'Configurable rule (inactive until owner policy confirmation)',
        payer: 'pending_policy',
        status: 'inactive_config',
      },
      {
        id: 'chg-2',
        chargeType: 'transport',
        label: 'SCRAPIO-Coordinated Transport Charge',
        calculationBasis: 'Quoted per-trip arrangement (pending operations confirmation)',
        payer: 'pending_policy',
        status: 'pending',
      },
    ],
  },
];

export const DEV_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-dev-01',
    title: 'Sample Offer Received (Dev Fixture)',
    body: 'Verified Industrial Recycler #B-209 submitted a partial-lot offer for 6 MT.',
    category: 'offer',
    read: false,
    createdAt: '2026-12-21T14:21:00Z',
  },
  {
    id: 'notif-dev-02',
    title: 'Tax Profile Review Reminder (Dev Fixture)',
    body: 'Tax rules and HSN mapping remain marked Pending Review until verified.',
    category: 'account',
    read: true,
    createdAt: '2026-12-20T10:00:00Z',
  },
];

export const DEV_INVITATIONS: BusinessInvitation[] = [
  {
    id: 'inv-dev-01',
    email: 'plant.ops@example-factory.invalid',
    role: 'seller',
    status: 'pending',
    expiresAt: '2026-12-29T00:00:00Z',
  },
];
