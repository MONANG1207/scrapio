import { getSupabaseClient } from '@/lib/supabase/client';
import type {
  AppNotification,
  BusinessInvitation,
  BusinessProfile,
  BusinessVerificationStatus,
  DealChargeLine,
  ListingStatus,
  OfferRecord,
  OfferStatus,
  ScrapCategory,
  ScrapListing,
  SupportedLocale,
  TransactionRecord,
  TransactionStatus,
  TransportStatus,
  UserRole,
} from '@/types/domain';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase is not configured. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env.'
    );
  }
  return client;
}

export interface AuthContextPayload {
  authenticated: boolean;
  role: UserRole | null;
  business: BusinessProfile | null;
  preferredLocale: SupportedLocale;
}

export interface BusinessDocumentRecord {
  id: string;
  businessId: string;
  docType: string;
  storagePath: string;
  mimeType: string;
  fileSizeBytes: number;
  reviewState: 'pending' | 'approved' | 'rejected' | 'needs_update';
  reviewerNotes?: string | null;
  createdAt: string;
}

export interface AdminBusinessQueueItem extends BusinessProfile {
  verificationNotes?: string | null;
  createdAt: string;
}

export interface BuyerRequirementRecord {
  id: string;
  buyerBusinessId: string;
  categoryId?: string | null;
  materialNotes: string;
  estimatedQuantity: string;
  unit: 'MT' | 'kg' | 'lot';
  preferredRegions: string;
  status: 'active' | 'paused' | 'fulfilled' | 'archived';
  createdAt: string;
}

export interface WeighmentRecordItem {
  id: string;
  transactionId: string;
  grossWeight?: number | null;
  tareWeight?: number | null;
  netWeight: number;
  unit: 'MT' | 'kg' | 'lot';
  sourceType: 'loading_weighbridge' | 'unloading_weighbridge' | 'third_party_weighbridge';
  measuredAt: string;
  evidenceStoragePath?: string | null;
  notes?: string | null;
}

export interface DisclosedContactPayload {
  transaction_id: string;
  business_id: string;
  display_name: string;
  legal_name: string;
  exact_address: string;
  primary_contact_phone: string;
  primary_contact_email: string;
}

// ============================================================
// Phase 3: Auth, Profile, Business Onboarding, Team & Deletion
// ============================================================

export async function fetchMyAuthContext(): Promise<AuthContextPayload> {
  const client = requireClient();
  const { data, error } = await client.rpc('get_my_auth_context');
  if (error) throw new Error(error.message);
  const raw = (data ?? {}) as {
    authenticated?: boolean;
    role?: UserRole | null;
    profile?: { preferred_locale?: SupportedLocale } | null;
    business?: BusinessProfile | null;
  };
  return {
    authenticated: Boolean(raw.authenticated),
    role: raw.role ?? null,
    business: raw.business ?? null,
    preferredLocale: raw.profile?.preferred_locale ?? 'en',
  };
}

export async function updateMyLocale(locale: SupportedLocale): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('update_my_locale', { p_locale: locale });
  if (error) throw new Error(error.message);
}

export async function upsertBusinessProfile(params: {
  displayName: string;
  legalName: string;
  businessType: BusinessProfile['businessType'];
  city: string;
  state: string;
  regionLabel?: string;
  exactAddress?: string;
  primaryContactPhone?: string;
  gstin?: string;
}): Promise<AuthContextPayload> {
  const client = requireClient();
  const { data, error } = await client.rpc('upsert_business_profile', {
    p_display_name: params.displayName,
    p_legal_name: params.legalName,
    p_business_type: params.businessType,
    p_city: params.city,
    p_state: params.state,
    p_region_label: params.regionLabel ?? null,
    p_exact_address: params.exactAddress ?? '',
    p_primary_contact_phone: params.primaryContactPhone ?? '',
    p_gstin: params.gstin ?? null,
  });
  if (error) throw new Error(error.message);
  const raw = data as { role?: UserRole | null; business?: BusinessProfile | null };
  return {
    authenticated: true,
    role: raw.role ?? null,
    business: raw.business ?? null,
    preferredLocale: 'en',
  };
}

export async function uploadPrivateFile(params: {
  bucket: 'business-documents' | 'invoices-tax-docs' | 'weighment-proofs' | 'scrap-media';
  storagePath: string;
  fileUri: string;
  mimeType: string;
}): Promise<string> {
  const client = requireClient();
  const response = await fetch(params.fileUri);
  const buffer = await response.arrayBuffer();
  const { error } = await client.storage.from(params.bucket).upload(params.storagePath, buffer, {
    contentType: params.mimeType,
    upsert: false,
  });
  if (error) throw new Error(error.message);
  return params.storagePath;
}

export async function createSignedStorageUrl(
  bucket: 'business-documents' | 'invoices-tax-docs' | 'weighment-proofs' | 'scrap-media',
  storagePath: string,
  expiresInSeconds = 120
): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(storagePath, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? 'Could not generate short-lived signed URL.');
  }
  return data.signedUrl;
}

export async function uploadBusinessVerificationDocument(params: {
  businessId: string;
  docType: string;
  fileName: string;
  fileUri: string;
  mimeType: string;
  fileSizeBytes: number;
}): Promise<BusinessDocumentRecord> {
  const client = requireClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Authentication required.');

  const safeName = params.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${params.businessId}/${Date.now()}_${safeName}`;
  await uploadPrivateFile({
    bucket: 'business-documents',
    storagePath,
    fileUri: params.fileUri,
    mimeType: params.mimeType,
  });

  const { data, error } = await client
    .from('business_documents')
    .insert({
      business_id: params.businessId,
      doc_type: params.docType,
      storage_path: storagePath,
      mime_type: params.mimeType,
      file_size_bytes: params.fileSizeBytes,
      uploaded_by: user.id,
    })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return {
    id: data.id,
    businessId: data.business_id,
    docType: data.doc_type,
    storagePath: data.storage_path,
    mimeType: data.mime_type,
    fileSizeBytes: data.file_size_bytes,
    reviewState: data.review_state,
    reviewerNotes: data.reviewer_notes,
    createdAt: data.created_at,
  };
}

export async function listBusinessDocuments(businessId: string): Promise<BusinessDocumentRecord[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('business_documents')
    .select('*')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((d) => ({
    id: d.id,
    businessId: d.business_id,
    docType: d.doc_type,
    storagePath: d.storage_path,
    mimeType: d.mime_type,
    fileSizeBytes: d.file_size_bytes,
    reviewState: d.review_state,
    reviewerNotes: d.reviewer_notes,
    createdAt: d.created_at,
  }));
}

export async function submitBusinessVerification(businessId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('submit_business_verification', {
    p_business_id: businessId,
  });
  if (error) throw new Error(error.message);
}

export async function listBusinessesForAdmin(): Promise<AdminBusinessQueueItem[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('businesses')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((b) => ({
    id: b.id,
    displayName: b.display_name,
    legalName: b.legal_name,
    businessType: b.business_type,
    city: b.city,
    state: b.state,
    regionLabel: b.region_label,
    verificationStatus: b.verification_status as BusinessVerificationStatus,
    taxProfileReviewState: 'pending_review',
    verificationNotes: b.verification_notes,
    createdAt: b.created_at,
  }));
}

export async function adminDecideBusinessVerification(params: {
  businessId: string;
  targetStatus: 'approved' | 'rejected' | 'more_information_required' | 'suspended';
  reason: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('admin_decide_business_verification', {
    p_business_id: params.businessId,
    p_target_status: params.targetStatus,
    p_reason: params.reason,
  });
  if (error) throw new Error(error.message);
}

export async function listBusinessInvitations(businessId: string): Promise<BusinessInvitation[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('business_invitations')
    .select('id, invited_email, member_role, status, expires_at')
    .eq('business_id', businessId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((i) => ({
    id: i.id,
    email: i.invited_email,
    role: i.member_role,
    status: i.status,
    expiresAt: i.expires_at,
  }));
}

export async function createBusinessInvitation(params: {
  businessId: string;
  invitedEmail: string;
  expiresHours?: number;
}): Promise<{ invitation_id: string; expires_at: string; token: string }> {
  const client = requireClient();
  const { data, error } = await client.rpc('create_business_invitation', {
    p_business_id: params.businessId,
    p_invited_email: params.invitedEmail,
    p_expires_hours: params.expiresHours ?? 168,
  });
  if (error) throw new Error(error.message);
  return data as { invitation_id: string; expires_at: string; token: string };
}

export async function acceptBusinessInvitation(token: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('accept_business_invitation', { p_token: token });
  if (error) throw new Error(error.message);
}

export async function revokeBusinessInvitation(invitationId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('revoke_business_invitation', {
    p_invitation_id: invitationId,
  });
  if (error) throw new Error(error.message);
}

export async function requestAccountDeletion(params: {
  businessId?: string | null;
  reason: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('request_account_deletion', {
    p_business_id: params.businessId ?? null,
    p_reason: params.reason,
  });
  if (error) throw new Error(error.message);
}

export async function upsertBusinessTaxProfile(params: {
  businessId: string;
  legalName: string;
  billingAddress: string;
  gstin?: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('upsert_business_tax_profile', {
    p_business_id: params.businessId,
    p_legal_name: params.legalName,
    p_billing_address: params.billingAddress,
    p_gstin: params.gstin ?? null,
  });
  if (error) throw new Error(error.message);
}

// ============================================================
// Phase 4: Categories, Listings & Moderation
// ============================================================

export async function listActiveCategories(): Promise<ScrapCategory[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('scrap_categories')
    .select('*')
    .eq('is_active', true)
    .order('name', { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []).map((c) => ({
    id: c.id,
    name: c.name,
    code: c.code,
    description: c.description,
    isActive: c.is_active,
  }));
}

export async function listSellerListings(sellerBusinessId: string): Promise<ScrapListing[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('scrap_listings')
    .select('*, scrap_categories(name), scrap_media(count)')
    .eq('seller_business_id', sellerBusinessId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((l: any) => ({
    id: l.id,
    sellerBusinessId: l.seller_business_id,
    sellerPublicLabel: 'My Industrial Facility',
    categoryId: l.category_id,
    categoryName: l.scrap_categories?.name ?? 'Industrial Scrap',
    title: l.title,
    description: l.description,
    gradeOrCondition: l.grade_or_condition,
    originalQuantity: Number(l.original_quantity),
    reservedQuantity: Number(l.reserved_quantity),
    committedQuantity: Number(l.committed_quantity),
    remainingQuantity: Number(l.remaining_quantity),
    unit: l.unit,
    broadLocation: l.broad_location,
    availabilityWindow: l.availability_window,
    expiresAt: l.expires_at,
    status: l.status as ListingStatus,
    photoCount: l.scrap_media?.[0]?.count ?? 0,
    createdAt: l.created_at,
  }));
}

export async function listAdminModerationListings(): Promise<ScrapListing[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('scrap_listings')
    .select('*, scrap_categories(name), scrap_media(count)')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((l: any) => ({
    id: l.id,
    sellerBusinessId: l.seller_business_id,
    sellerPublicLabel: `Seller #${String(l.seller_business_id).slice(0, 6).toUpperCase()}`,
    categoryId: l.category_id,
    categoryName: l.scrap_categories?.name ?? 'Industrial Scrap',
    title: l.title,
    description: l.description,
    gradeOrCondition: l.grade_or_condition,
    originalQuantity: Number(l.original_quantity),
    reservedQuantity: Number(l.reserved_quantity),
    committedQuantity: Number(l.committed_quantity),
    remainingQuantity: Number(l.remaining_quantity),
    unit: l.unit,
    broadLocation: l.broad_location,
    availabilityWindow: l.availability_window,
    expiresAt: l.expires_at,
    status: l.status as ListingStatus,
    photoCount: l.scrap_media?.[0]?.count ?? 0,
    createdAt: l.created_at,
  }));
}

export async function createScrapListing(params: {
  businessId: string;
  categoryId: string;
  title: string;
  description: string;
  gradeOrCondition: string;
  quantity: number;
  unit: 'MT' | 'kg' | 'lot';
  broadLocation: string;
  availabilityWindow: string;
  photos?: { uri: string; mimeType: string; fileSizeBytes: number; fileName: string }[];
  submitImmediately?: boolean;
}): Promise<ScrapListing> {
  const client = requireClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Authentication required.');

  const { data, error } = await client.rpc('create_scrap_listing', {
    p_category_id: params.categoryId,
    p_title: params.title,
    p_description: params.description,
    p_grade_or_condition: params.gradeOrCondition,
    p_quantity: params.quantity,
    p_unit: params.unit,
    p_broad_location: params.broadLocation,
    p_availability_window: params.availabilityWindow,
    p_submit_immediately: params.submitImmediately ?? true,
  });
  if (error) throw new Error(error.message);

  const listingId = data.id as string;
  if (params.photos && params.photos.length > 0) {
    for (let i = 0; i < params.photos.length; i++) {
      const p = params.photos[i];
      const safeName = p.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      const storagePath = `${params.businessId}/${listingId}/${i}_${Date.now()}_${safeName}`;
      await uploadPrivateFile({
        bucket: 'scrap-media',
        storagePath,
        fileUri: p.uri,
        mimeType: p.mimeType,
      });
      const { error: mediaErr } = await client.from('scrap_media').insert({
        listing_id: listingId,
        storage_path: storagePath,
        mime_type: p.mimeType,
        file_size_bytes: p.fileSizeBytes,
        sort_order: i,
        uploaded_by: user.id,
      });
      if (mediaErr) throw new Error(mediaErr.message);
    }
  }

  return {
    id: data.id,
    sellerBusinessId: data.seller_business_id,
    sellerPublicLabel: 'My Industrial Facility',
    categoryId: data.category_id,
    categoryName: '',
    title: data.title,
    description: data.description,
    gradeOrCondition: data.grade_or_condition,
    originalQuantity: Number(data.original_quantity),
    reservedQuantity: Number(data.reserved_quantity),
    committedQuantity: Number(data.committed_quantity),
    remainingQuantity: Number(data.remaining_quantity),
    unit: data.unit,
    broadLocation: data.broad_location,
    availabilityWindow: data.availability_window,
    expiresAt: data.expires_at,
    status: data.status as ListingStatus,
    photoCount: params.photos?.length ?? 0,
    createdAt: data.created_at,
  };
}

export async function transitionEntityStatus(params: {
  entityType: 'listing' | 'offer' | 'transaction' | 'transport';
  entityId: string;
  targetStatus: ListingStatus | OfferStatus | TransactionStatus | TransportStatus;
  reason?: string;
  metadata?: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const client = requireClient();
  const { data, error } = await client.rpc('transition_entity_status', {
    p_entity_type: params.entityType,
    p_entity_id: params.entityId,
    p_target_status: params.targetStatus,
    p_reason: params.reason ?? null,
    p_metadata: params.metadata ?? {},
  });
  if (error) throw new Error(error.message);
  return (data ?? {}) as Record<string, unknown>;
}

// ============================================================
// Phase 5: Buyer Discovery, Requirements & Private Offers
// ============================================================

export async function listApprovedListingsPublic(): Promise<ScrapListing[]> {
  const client = requireClient();
  const { data, error } = await client.rpc('get_approved_listings_public');
  if (error) throw new Error(error.message);
  return (data ?? []).map((l: any) => ({
    id: l.id,
    sellerBusinessId: l.seller_business_id,
    sellerPublicLabel: l.seller_public_label,
    categoryId: l.category_id,
    categoryName: l.category_name,
    title: l.title,
    description: l.description,
    gradeOrCondition: l.grade_or_condition,
    originalQuantity: Number(l.original_quantity),
    reservedQuantity: Number(l.reserved_quantity),
    committedQuantity: Number(l.committed_quantity),
    remainingQuantity: Number(l.remaining_quantity),
    unit: l.unit,
    broadLocation: l.broad_location,
    availabilityWindow: l.availability_window,
    expiresAt: l.expires_at,
    status: l.status as ListingStatus,
    photoCount: Number(l.photo_count ?? 0),
    createdAt: l.created_at,
  }));
}

export async function listBuyerRequirements(
  buyerBusinessId: string
): Promise<BuyerRequirementRecord[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('buyer_requirements')
    .select('*')
    .eq('buyer_business_id', buyerBusinessId)
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    buyerBusinessId: r.buyer_business_id,
    categoryId: r.category_id,
    materialNotes: r.material_notes,
    estimatedQuantity: r.estimated_quantity,
    unit: r.unit,
    preferredRegions: r.preferred_regions,
    status: r.status,
    createdAt: r.created_at,
  }));
}

export async function createBuyerRequirement(params: {
  buyerBusinessId: string;
  materialNotes: string;
  estimatedQuantity: string;
  preferredRegions: string;
}): Promise<void> {
  const client = requireClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Authentication required.');

  const { error } = await client.from('buyer_requirements').insert({
    buyer_business_id: params.buyerBusinessId,
    material_notes: params.materialNotes,
    estimated_quantity: params.estimatedQuantity,
    preferred_regions: params.preferredRegions,
    created_by: user.id,
  });
  if (error) throw new Error(error.message);
}

export async function listListingOffersMasked(listingId: string): Promise<OfferRecord[]> {
  const client = requireClient();
  const { data, error } = await client.rpc('get_listing_offers_masked', {
    p_listing_id: listingId,
  });
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapOfferRow);
}

export async function listMyOffersBuyer(): Promise<OfferRecord[]> {
  const client = requireClient();
  const { data, error } = await client.rpc('get_my_offers_buyer');
  if (error) throw new Error(error.message);
  return (data ?? []).map(mapOfferRow);
}

function mapOfferRow(o: any): OfferRecord {
  return {
    id: o.id,
    listingId: o.listing_id,
    listingTitle: o.listing_title,
    buyerBusinessId: o.buyer_business_id,
    buyerPublicLabel: o.buyer_public_label,
    offeredQuantity: Number(o.offered_quantity),
    unit: o.unit,
    priceBasis: o.price_basis,
    offeredPricePerUnit: Number(o.offered_price_per_unit),
    currency: 'INR',
    terms: o.terms,
    expiresAt: o.expires_at,
    createdByRole: o.created_by_role,
    previousOfferId: o.previous_offer_id ?? undefined,
    status: o.status as OfferStatus,
    createdAt: o.created_at,
  };
}

export async function submitPrivateOffer(params: {
  listingId: string;
  offeredQuantity: number;
  offeredPricePerUnit: number;
  priceBasis: string;
  validityHours: number;
  terms: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('submit_private_offer', {
    p_listing_id: params.listingId,
    p_offered_quantity: params.offeredQuantity,
    p_offered_price_per_unit: params.offeredPricePerUnit,
    p_price_basis: params.priceBasis,
    p_validity_hours: params.validityHours,
    p_terms: params.terms,
  });
  if (error) throw new Error(error.message);
}

// ============================================================
// Phase 6 & 7: Transactions, Tax, Economics, Contact & Transport
// ============================================================

export interface TransactionOverviewItem extends TransactionRecord {
  transportJobId?: string | null;
  pickupLat?: number | null;
  pickupLng?: number | null;
  deliveryLat?: number | null;
  deliveryLng?: number | null;
}

export async function listTransactionsOverview(): Promise<TransactionOverviewItem[]> {
  const client = requireClient();
  const { data, error } = await client.rpc('get_transactions_overview');
  if (error) throw new Error(error.message);
  return (data ?? []).map((t: any) => ({
    id: t.id,
    referenceCode: t.reference_code,
    listingId: t.listing_id,
    materialSummary: t.material_summary,
    sellerLabel: t.seller_label,
    buyerLabel: t.buyer_label,
    quantity: Number(t.quantity),
    unit: t.unit,
    agreedRatePerUnit: Number(t.agreed_rate_per_unit),
    currency: 'INR',
    status: t.status as TransactionStatus,
    transportJobId: t.transport_job_id,
    transportStatus: (t.transport_status ?? undefined) as TransportStatus | undefined,
    plannedPickupWindow: t.planned_pickup_window ?? undefined,
    pickupLat: t.pickup_lat,
    pickupLng: t.pickup_lng,
    deliveryLat: t.delivery_lat,
    deliveryLng: t.delivery_lng,
    hsnCode: t.hsn_code ?? undefined,
    taxTreatmentState: (t.tax_treatment_state ?? 'pending_review') as 'pending_review' | 'configured',
    invoiceNumber: t.invoice_number ?? undefined,
    ewayBillNumber: t.eway_bill_number ?? undefined,
    weighmentNetWeight: t.weighment_net_weight ? Number(t.weighment_net_weight) : undefined,
    weighmentUnit: t.weighment_unit ?? undefined,
    settlementStatus: (t.settlement_status ?? 'pending') as 'pending' | 'partial' | 'settled',
    charges: (Array.isArray(t.charges) ? t.charges : []) as DealChargeLine[],
    contactDisclosed: Boolean(t.contact_disclosed),
    updatedAt: t.updated_at,
  }));
}

export async function getDisclosedCounterpartyContact(
  transactionId: string,
  breakGlassReason?: string
): Promise<DisclosedContactPayload> {
  const client = requireClient();
  const { data, error } = await client.rpc('get_disclosed_counterparty_contact', {
    p_transaction_id: transactionId,
    p_break_glass_reason: breakGlassReason ?? null,
  });
  if (error) throw new Error(error.message);
  return data as DisclosedContactPayload;
}

export interface AdminDealChargeItem extends DealChargeLine {
  internalPartnerCost?: number | null;
  rateOrFormula?: string;
}

export async function getAdminDealCharges(
  transactionId: string
): Promise<AdminDealChargeItem[]> {
  const client = requireClient();
  const { data, error } = await client.rpc('get_admin_deal_charges', {
    p_transaction_id: transactionId,
  });
  if (error) throw new Error(error.message);
  return (data ?? []).map((c: any) => ({
    id: c.id,
    chargeType: c.charge_type,
    label: c.label,
    calculationBasis: c.calculation_basis,
    rateOrFormula: c.rate_or_formula,
    quotedAmount: c.quoted_amount ? Number(c.quoted_amount) : undefined,
    finalAmount: c.final_amount ? Number(c.final_amount) : undefined,
    payer: c.payer,
    status: c.status,
    internalPartnerCost: c.internal_partner_cost ? Number(c.internal_partner_cost) : null,
  }));
}

export async function recordWeighment(params: {
  transactionId: string;
  netWeight: number;
  unit: 'MT' | 'kg' | 'lot';
  sourceType: 'loading_weighbridge' | 'unloading_weighbridge' | 'third_party_weighbridge';
  notes?: string;
  evidenceFile?: { uri: string; mimeType: string; fileName: string };
}): Promise<void> {
  const client = requireClient();
  let evidencePath: string | null = null;
  if (params.evidenceFile) {
    const safeName = params.evidenceFile.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    evidencePath = `${params.transactionId}/weighment_${Date.now()}_${safeName}`;
    await uploadPrivateFile({
      bucket: 'weighment-proofs',
      storagePath: evidencePath,
      fileUri: params.evidenceFile.uri,
      mimeType: params.evidenceFile.mimeType,
    });
  }
  const { error } = await client.rpc('record_weighment', {
    p_transaction_id: params.transactionId,
    p_net_weight: params.netWeight,
    p_unit: params.unit,
    p_source_type: params.sourceType,
    p_evidence_storage_path: evidencePath,
    p_notes: params.notes ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function confirmDelivery(params: {
  transactionId: string;
  receiverName: string;
  conditionNotes?: string;
  evidenceFile?: { uri: string; mimeType: string; fileName: string };
}): Promise<void> {
  const client = requireClient();
  let evidencePath: string | null = null;
  if (params.evidenceFile) {
    const safeName = params.evidenceFile.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    evidencePath = `${params.transactionId}/delivery_${Date.now()}_${safeName}`;
    await uploadPrivateFile({
      bucket: 'weighment-proofs',
      storagePath: evidencePath,
      fileUri: params.evidenceFile.uri,
      mimeType: params.evidenceFile.mimeType,
    });
  }
  const { error } = await client.rpc('confirm_delivery', {
    p_transaction_id: params.transactionId,
    p_receiver_name: params.receiverName,
    p_condition_notes: params.conditionNotes ?? null,
    p_evidence_storage_path: evidencePath,
  });
  if (error) throw new Error(error.message);
}

export async function adminUpdateTransportCoordinates(params: {
  transportJobId: string;
  pickupLat: number;
  pickupLng: number;
  deliveryLat: number;
  deliveryLng: number;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('admin_update_transport_coordinates', {
    p_transport_job_id: params.transportJobId,
    p_pickup_lat: params.pickupLat,
    p_pickup_lng: params.pickupLng,
    p_delivery_lat: params.deliveryLat,
    p_delivery_lng: params.deliveryLng,
  });
  if (error) throw new Error(error.message);
}

export async function adminUpsertTaxLine(params: {
  transactionId: string;
  materialDescription: string;
  hsnCode: string;
  quantity: number;
  unit: 'MT' | 'kg' | 'lot';
  taxableValue: number;
  cgstRate?: number;
  sgstRate?: number;
  igstRate?: number;
  taxTreatmentState?: 'pending_review' | 'configured';
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('admin_upsert_tax_line', {
    p_transaction_id: params.transactionId,
    p_material_description: params.materialDescription,
    p_hsn_code: params.hsnCode,
    p_quantity: params.quantity,
    p_unit: params.unit,
    p_taxable_value: params.taxableValue,
    p_cgst_rate: params.cgstRate ?? 0,
    p_sgst_rate: params.sgstRate ?? 0,
    p_igst_rate: params.igstRate ?? 0,
    p_tax_treatment_state: params.taxTreatmentState ?? 'configured',
  });
  if (error) throw new Error(error.message);
}

export async function adminRecordInvoice(params: {
  transactionId: string;
  invoiceNumber: string;
  invoiceDate: string;
  invoiceType: 'seller_tax_invoice' | 'scrapio_service_invoice' | 'credit_note' | 'debit_note';
  issuerParty: string;
  recipientParty: string;
  taxableValue: number;
  taxTotal: number;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('admin_record_invoice', {
    p_transaction_id: params.transactionId,
    p_invoice_number: params.invoiceNumber,
    p_invoice_date: params.invoiceDate,
    p_invoice_type: params.invoiceType,
    p_issuer_party: params.issuerParty,
    p_recipient_party: params.recipientParty,
    p_taxable_value: params.taxableValue,
    p_tax_total: params.taxTotal,
  });
  if (error) throw new Error(error.message);
}

export async function adminRecordEwayBill(params: {
  transactionId: string;
  ewayBillNumber: string;
  transporterDetails?: string;
  vehicleNumber?: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('admin_record_eway_bill', {
    p_transaction_id: params.transactionId,
    p_eway_bill_number: params.ewayBillNumber,
    p_transporter_details: params.transporterDetails ?? '',
    p_vehicle_number: params.vehicleNumber ?? '',
  });
  if (error) throw new Error(error.message);
}

export async function adminRecordSettlement(params: {
  transactionId: string;
  amountDue: number;
  paymentReference: string;
  status: 'pending' | 'partial' | 'settled';
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.rpc('admin_record_settlement', {
    p_transaction_id: params.transactionId,
    p_amount_due: params.amountDue,
    p_payment_reference: params.paymentReference,
    p_status: params.status,
  });
  if (error) throw new Error(error.message);
}

// ============================================================
// Phase 8: Notifications
// ============================================================

export async function listNotifications(): Promise<AppNotification[]> {
  const client = requireClient();
  const { data, error } = await client
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    category: n.category,
    read: Boolean(n.is_read),
    createdAt: n.created_at,
  }));
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('notifications')
    .update({ is_read: true })
    .eq('id', notificationId);
  if (error) throw new Error(error.message);
}

export async function markAllNotificationsRead(): Promise<void> {
  const client = requireClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Authentication required.');
  const { error } = await client
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', user.id)
    .eq('is_read', false);
  if (error) throw new Error(error.message);
}
