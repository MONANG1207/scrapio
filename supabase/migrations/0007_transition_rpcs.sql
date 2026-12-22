-- 0007_transition_rpcs.sql
-- Server-side PostgreSQL RPCs enforcing:
-- 1. Auth context & business verification gates
-- 2. Exact transition matrix matching src/lib/transitions/stateMachine.ts
-- 3. Atomic partial-quantity reservation via SELECT ... FOR UPDATE
-- 4. Server-enforced offer & listing expiry (expires_at > now())
-- 5. Staged contact disclosure & break-glass audit logging
-- 6. Admin/Ops finance, tax, and transport workflows

-- ============================================================
-- Helper: internal audit + history + notification writers
-- ============================================================

CREATE OR REPLACE FUNCTION public._write_history_and_audit(
  p_entity_type TEXT,
  p_entity_id UUID,
  p_previous_status TEXT,
  p_new_status TEXT,
  p_actor_role TEXT,
  p_action TEXT,
  p_reason TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.transaction_status_history (
    entity_type, entity_id, previous_status, new_status,
    actor_user_id, actor_role, reason, metadata
  )
  VALUES (
    p_entity_type, p_entity_id, p_previous_status, p_new_status,
    auth.uid(), p_actor_role, p_reason, COALESCE(p_metadata, '{}'::jsonb)
  );

  INSERT INTO public.audit_logs (
    actor_user_id, actor_role, action, entity_type, entity_id,
    before_state, after_state, reason
  )
  VALUES (
    auth.uid(), p_actor_role, p_action, p_entity_type, p_entity_id,
    jsonb_build_object('status', p_previous_status),
    jsonb_build_object('status', p_new_status, 'metadata', COALESCE(p_metadata, '{}'::jsonb)),
    p_reason
  );
END;
$$;

CREATE OR REPLACE FUNCTION public._notify_business_members(
  p_business_id UUID,
  p_title TEXT,
  p_body TEXT,
  p_category TEXT,
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, body, category, entity_type, entity_id)
  SELECT bm.user_id, p_title, p_body, p_category, p_entity_type, p_entity_id
  FROM public.business_members bm
  WHERE bm.business_id = p_business_id
    AND bm.status = 'active';
END;
$$;

CREATE OR REPLACE FUNCTION public._notify_internal_staff(
  p_title TEXT,
  p_body TEXT,
  p_category TEXT,
  p_entity_type TEXT,
  p_entity_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, body, category, entity_type, entity_id)
  SELECT p.id, p_title, p_body, p_category, p_entity_type, p_entity_id
  FROM public.profiles p
  WHERE p.internal_role IN ('admin', 'operations')
    AND p.account_state = 'active';
END;
$$;

-- ============================================================
-- 1. Auth Context & Onboarding / Team / Account Governance RPCs
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_my_auth_context()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_profile public.profiles%ROWTYPE;
  v_member public.business_members%ROWTYPE;
  v_business public.businesses%ROWTYPE;
  v_tax public.business_tax_profiles%ROWTYPE;
  v_role TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RETURN jsonb_build_object('authenticated', FALSE);
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;

  SELECT bm.* INTO v_member
  FROM public.business_members bm
  WHERE bm.user_id = v_uid AND bm.status = 'active'
  ORDER BY bm.is_owner DESC, bm.created_at ASC
  LIMIT 1;

  IF v_member.business_id IS NOT NULL THEN
    SELECT * INTO v_business FROM public.businesses WHERE id = v_member.business_id;
    SELECT * INTO v_tax FROM public.business_tax_profiles WHERE business_id = v_member.business_id;
  END IF;

  v_role := COALESCE(v_profile.internal_role, v_member.member_role);

  RETURN jsonb_build_object(
    'authenticated', TRUE,
    'profile', to_jsonb(v_profile),
    'role', v_role,
    'member', to_jsonb(v_member),
    'business', CASE WHEN v_business.id IS NOT NULL THEN
      jsonb_build_object(
        'id', v_business.id,
        'displayName', v_business.display_name,
        'legalName', v_business.legal_name,
        'businessType', v_business.business_type,
        'city', v_business.city,
        'state', v_business.state,
        'regionLabel', v_business.region_label,
        'exactAddress', v_business.exact_address,
        'primaryContactPhone', v_business.primary_contact_phone,
        'primaryContactEmail', v_business.primary_contact_email,
        'verificationStatus', v_business.verification_status,
        'gstin', v_tax.gstin,
        'billingAddress', v_tax.billing_address,
        'taxProfileReviewState', COALESCE(v_tax.review_state, 'pending_review')
      )
    ELSE NULL END
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_business_profile(
  p_display_name TEXT,
  p_legal_name TEXT,
  p_business_type TEXT,
  p_city TEXT,
  p_state TEXT,
  p_region_label TEXT DEFAULT NULL,
  p_exact_address TEXT DEFAULT '',
  p_primary_contact_phone TEXT DEFAULT '',
  p_gstin TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_biz_id UUID;
  v_role TEXT;
  v_clean_gstin TEXT := NULLIF(upper(trim(COALESCE(p_gstin, ''))), '');
  v_region TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  IF p_business_type NOT IN ('factory', 'manufacturer', 'recycler', 'processor', 'industrial_buyer') THEN
    RAISE EXCEPTION 'Invalid industrial business_type: %', p_business_type;
  END IF;

  IF v_clean_gstin IS NOT NULL AND v_clean_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$' THEN
    RAISE EXCEPTION 'Invalid 15-character GSTIN format.';
  END IF;

  v_region := COALESCE(NULLIF(trim(p_region_label), ''), trim(p_city) || ', ' || trim(p_state));

  SELECT bm.business_id, bm.member_role INTO v_biz_id, v_role
  FROM public.business_members bm
  WHERE bm.user_id = v_uid AND bm.status = 'active'
  ORDER BY bm.is_owner DESC, bm.created_at ASC
  LIMIT 1;

  IF v_biz_id IS NULL THEN
    v_role := CASE WHEN p_business_type IN ('factory', 'manufacturer') THEN 'seller' ELSE 'buyer' END;
    INSERT INTO public.businesses (
      display_name, legal_name, business_type, city, state, region_label,
      exact_address, primary_contact_phone, verification_status
    )
    VALUES (
      trim(p_display_name), trim(p_legal_name), p_business_type, trim(p_city), trim(p_state),
      v_region, trim(COALESCE(p_exact_address, '')), trim(COALESCE(p_primary_contact_phone, '')),
      'not_submitted'
    )
    RETURNING id INTO v_biz_id;

    INSERT INTO public.business_members (business_id, user_id, member_role, is_owner, status)
    VALUES (v_biz_id, v_uid, v_role, TRUE, 'active');
  ELSE
    UPDATE public.businesses
    SET display_name = trim(p_display_name),
        legal_name = trim(p_legal_name),
        business_type = p_business_type,
        city = trim(p_city),
        state = trim(p_state),
        region_label = v_region,
        exact_address = COALESCE(NULLIF(trim(p_exact_address), ''), exact_address),
        primary_contact_phone = COALESCE(NULLIF(trim(p_primary_contact_phone), ''), primary_contact_phone)
    WHERE id = v_biz_id;
  END IF;

  IF v_clean_gstin IS NOT NULL OR NULLIF(trim(COALESCE(p_exact_address, '')), '') IS NOT NULL THEN
    INSERT INTO public.business_tax_profiles (
      business_id, legal_name, billing_address, gstin, review_state, version, updated_by
    )
    VALUES (
      v_biz_id,
      trim(p_legal_name),
      COALESCE(NULLIF(trim(p_exact_address), ''), v_region),
      v_clean_gstin,
      'pending_review',
      1,
      v_uid
    )
    ON CONFLICT (business_id) DO UPDATE
      SET legal_name = EXCLUDED.legal_name,
          gstin = COALESCE(EXCLUDED.gstin, public.business_tax_profiles.gstin),
          billing_address = COALESCE(NULLIF(trim(p_exact_address), ''), public.business_tax_profiles.billing_address),
          review_state = 'pending_review',
          version = public.business_tax_profiles.version + 1,
          updated_by = v_uid;
  END IF;

  RETURN public.get_my_auth_context();
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_business_verification(p_business_id UUID)
RETURNS public.businesses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_prev TEXT;
  v_doc_count INT;
BEGIN
  IF NOT public.is_business_member(p_business_id) THEN
    RAISE EXCEPTION 'Only an active member of this business can submit verification.';
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id FOR UPDATE;
  v_prev := v_biz.verification_status;
  IF v_prev NOT IN ('not_submitted', 'more_information_required', 'rejected') THEN
    RAISE EXCEPTION 'Business verification cannot be submitted from status %.', v_prev;
  END IF;

  SELECT COUNT(*) INTO v_doc_count FROM public.business_documents WHERE business_id = p_business_id;
  IF v_doc_count = 0 THEN
    RAISE EXCEPTION 'Upload at least one verification document before submitting.';
  END IF;

  PERFORM set_config('scrapio.allow_governed_write', 'true', true);
  UPDATE public.businesses
  SET verification_status = 'under_review'
  WHERE id = p_business_id
  RETURNING * INTO v_biz;

  PERFORM public._write_history_and_audit(
    'verification', p_business_id, v_prev, 'under_review',
    'member', 'submit_verification', 'Submitted business verification documents'
  );
  PERFORM public._notify_internal_staff(
    'Business Verification Submitted',
    v_biz.display_name || ' submitted KYC documents for review.',
    'verification',
    'verification',
    p_business_id
  );

  RETURN v_biz;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_decide_business_verification(
  p_business_id UUID,
  p_target_status TEXT,
  p_reason TEXT
)
RETURNS public.businesses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_biz public.businesses%ROWTYPE;
  v_prev TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only SCRAPIO admins can change business verification status.';
  END IF;

  IF p_target_status NOT IN ('approved', 'rejected', 'more_information_required', 'suspended') THEN
    RAISE EXCEPTION 'Invalid verification target status: %', p_target_status;
  END IF;

  IF NULLIF(trim(COALESCE(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'An audit reason is required for business verification decisions.';
  END IF;

  SELECT * INTO v_biz FROM public.businesses WHERE id = p_business_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Business not found.';
  END IF;
  v_prev := v_biz.verification_status;

  PERFORM set_config('scrapio.allow_governed_write', 'true', true);
  UPDATE public.businesses
  SET verification_status = p_target_status,
      verification_notes = trim(p_reason),
      verified_by = auth.uid(),
      verified_at = CASE WHEN p_target_status = 'approved' THEN now() ELSE verified_at END
  WHERE id = p_business_id
  RETURNING * INTO v_biz;

  UPDATE public.business_documents
  SET review_state = CASE
        WHEN p_target_status = 'approved' THEN 'approved'
        WHEN p_target_status = 'rejected' THEN 'rejected'
        ELSE 'needs_update'
      END,
      reviewer_notes = trim(p_reason),
      reviewed_by = auth.uid()
  WHERE business_id = p_business_id;

  PERFORM public._write_history_and_audit(
    'verification', p_business_id, v_prev, p_target_status,
    'admin', 'admin_verification_decision', trim(p_reason)
  );
  PERFORM public._notify_business_members(
    p_business_id,
    'Verification Update: ' || replace(upper(p_target_status), '_', ' '),
    trim(p_reason),
    'verification',
    'verification',
    p_business_id
  );

  RETURN v_biz;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_business_invitation(
  p_business_id UUID,
  p_invited_email TEXT,
  p_member_role TEXT DEFAULT NULL,
  p_expires_hours INT DEFAULT 168
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_member public.business_members%ROWTYPE;
  v_role TEXT;
  v_raw_token TEXT;
  v_token_hash TEXT;
  v_inv public.business_invitations%ROWTYPE;
BEGIN
  SELECT * INTO v_member
  FROM public.business_members
  WHERE business_id = p_business_id AND user_id = v_uid AND status = 'active';

  IF NOT FOUND OR NOT v_member.is_owner THEN
    RAISE EXCEPTION 'Only an active business owner can invite teammates.';
  END IF;

  IF p_expires_hours < 1 OR p_expires_hours > 720 THEN
    RAISE EXCEPTION 'Invitation validity must be between 1 and 720 hours.';
  END IF;

  v_role := COALESCE(p_member_role, v_member.member_role);
  IF v_role NOT IN ('seller', 'buyer') OR v_role <> v_member.member_role THEN
    RAISE EXCEPTION 'Invitation role must match business member role (%).', v_member.member_role;
  END IF;

  v_raw_token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  v_token_hash := encode(sha256(convert_to(v_raw_token, 'UTF8')), 'hex');

  INSERT INTO public.business_invitations (
    business_id, invited_email, member_role, token_hash, status, expires_at, created_by
  )
  VALUES (
    p_business_id,
    lower(trim(p_invited_email)),
    v_role,
    v_token_hash,
    'pending',
    now() + make_interval(hours => p_expires_hours),
    v_uid
  )
  RETURNING * INTO v_inv;

  RETURN jsonb_build_object(
    'invitation_id', v_inv.id,
    'invited_email', v_inv.invited_email,
    'expires_at', v_inv.expires_at,
    'token', v_raw_token
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.accept_business_invitation(p_token TEXT)
RETURNS public.business_members
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_user_email TEXT;
  v_hash TEXT := encode(sha256(convert_to(trim(p_token), 'UTF8')), 'hex');
  v_inv public.business_invitations%ROWTYPE;
  v_member public.business_members%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT email INTO v_user_email FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_inv FROM public.business_invitations WHERE token_hash = v_hash FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation token is invalid.';
  END IF;
  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Invitation has already been used or revoked (status: %).', v_inv.status;
  END IF;
  IF v_inv.expires_at <= now() THEN
    UPDATE public.business_invitations SET status = 'expired' WHERE id = v_inv.id;
    RAISE EXCEPTION 'Invitation has expired.';
  END IF;
  IF lower(v_inv.invited_email) <> lower(v_user_email) THEN
    RAISE EXCEPTION 'This invitation was issued for a different work email address.';
  END IF;

  UPDATE public.business_invitations
  SET status = 'accepted', accepted_by = v_uid, accepted_at = now()
  WHERE id = v_inv.id;

  INSERT INTO public.business_members (business_id, user_id, member_role, is_owner, status)
  VALUES (v_inv.business_id, v_uid, v_inv.member_role, FALSE, 'active')
  ON CONFLICT (business_id, user_id) DO UPDATE
    SET status = 'active', member_role = EXCLUDED.member_role
  RETURNING * INTO v_member;

  RETURN v_member;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_account_deletion(
  p_business_id UUID DEFAULT NULL,
  p_reason TEXT DEFAULT ''
)
RETURNS public.account_deletion_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_req public.account_deletion_requests%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  IF NULLIF(trim(COALESCE(p_reason, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Reason is required for account deletion request.';
  END IF;

  INSERT INTO public.account_deletion_requests (user_id, business_id, reason, status)
  VALUES (v_uid, p_business_id, trim(p_reason), 'requested')
  RETURNING * INTO v_req;

  PERFORM set_config('scrapio.allow_governed_write', 'true', true);
  UPDATE public.profiles SET account_state = 'pending_deletion' WHERE id = v_uid;

  INSERT INTO public.audit_logs (
    actor_user_id, actor_role, action, entity_type, entity_id, reason
  )
  VALUES (
    v_uid, 'user', 'request_account_deletion', 'account_deletion_requests', v_req.id, trim(p_reason)
  );

  RETURN v_req;
END;
$$;

-- ============================================================
-- 2. Marketplace & Offer Creation RPCs
-- ============================================================

CREATE OR REPLACE FUNCTION public.create_scrap_listing(
  p_category_id UUID,
  p_title TEXT,
  p_description TEXT,
  p_grade_or_condition TEXT,
  p_quantity NUMERIC,
  p_unit TEXT,
  p_broad_location TEXT,
  p_availability_window TEXT,
  p_submit_immediately BOOLEAN DEFAULT TRUE
)
RETURNS public.scrap_listings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_biz_id UUID;
  v_verified BOOLEAN;
  v_listing public.scrap_listings%ROWTYPE;
  v_status TEXT;
BEGIN
  SELECT bm.business_id, (b.verification_status = 'approved')
  INTO v_biz_id, v_verified
  FROM public.business_members bm
  JOIN public.businesses b ON b.id = bm.business_id
  WHERE bm.user_id = v_uid AND bm.status = 'active' AND bm.member_role = 'seller'
  LIMIT 1;

  IF v_biz_id IS NULL THEN
    RAISE EXCEPTION 'Only an active seller business member can create scrap listings.';
  END IF;

  IF p_submit_immediately AND NOT v_verified THEN
    RAISE EXCEPTION 'Business verification approval is required before submitting listings for moderation.';
  END IF;

  v_status := CASE WHEN p_submit_immediately THEN 'submitted' ELSE 'draft' END;

  INSERT INTO public.scrap_listings (
    seller_business_id, category_id, title, description, grade_or_condition,
    original_quantity, reserved_quantity, committed_quantity, remaining_quantity,
    unit, broad_location, availability_window, status, created_by
  )
  VALUES (
    v_biz_id, p_category_id, trim(p_title), trim(p_description), trim(p_grade_or_condition),
    p_quantity, 0, 0, p_quantity,
    p_unit, trim(p_broad_location), trim(p_availability_window), v_status, v_uid
  )
  RETURNING * INTO v_listing;

  PERFORM public._write_history_and_audit(
    'listing', v_listing.id, NULL, v_status,
    'seller', 'create_listing', 'Listing created'
  );

  IF v_status = 'submitted' THEN
    PERFORM public._notify_internal_staff(
      'New Listing Submitted',
      v_listing.title || ' is waiting for admin moderation.',
      'listing',
      'listing',
      v_listing.id
    );
  END IF;

  RETURN v_listing;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_private_offer(
  p_listing_id UUID,
  p_offered_quantity NUMERIC,
  p_offered_price_per_unit NUMERIC,
  p_price_basis TEXT,
  p_validity_hours INT,
  p_terms TEXT
)
RETURNS public.offers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_buyer_biz_id UUID;
  v_buyer_verified BOOLEAN;
  v_listing public.scrap_listings%ROWTYPE;
  v_offer public.offers%ROWTYPE;
BEGIN
  SELECT bm.business_id, (b.verification_status = 'approved')
  INTO v_buyer_biz_id, v_buyer_verified
  FROM public.business_members bm
  JOIN public.businesses b ON b.id = bm.business_id
  WHERE bm.user_id = v_uid AND bm.status = 'active' AND bm.member_role = 'buyer'
  LIMIT 1;

  IF v_buyer_biz_id IS NULL THEN
    RAISE EXCEPTION 'Only an active buyer business member can submit offers.';
  END IF;

  IF NOT v_buyer_verified THEN
    RAISE EXCEPTION 'Business verification approval is required before submitting offers.';
  END IF;

  IF p_validity_hours < 1 OR p_validity_hours > 720 THEN
    RAISE EXCEPTION 'Offer validity must be between 1 and 720 hours.';
  END IF;

  SELECT * INTO v_listing FROM public.scrap_listings WHERE id = p_listing_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Listing not found.';
  END IF;
  IF v_listing.seller_business_id = v_buyer_biz_id THEN
    RAISE EXCEPTION 'A business cannot submit an offer on its own listing.';
  END IF;
  IF v_listing.status <> 'approved' THEN
    RAISE EXCEPTION 'Offers can only be submitted on approved listings (current: %).', v_listing.status;
  END IF;
  IF v_listing.expires_at <= now() THEN
    RAISE EXCEPTION 'This scrap listing has expired.';
  END IF;
  IF p_offered_quantity <= 0 OR p_offered_quantity > v_listing.remaining_quantity THEN
    RAISE EXCEPTION 'Offered quantity (%) exceeds remaining available quantity (%).', p_offered_quantity, v_listing.remaining_quantity;
  END IF;

  INSERT INTO public.offers (
    listing_id, buyer_business_id, offered_quantity, unit, price_basis,
    offered_price_per_unit, currency, terms, expires_at,
    created_by_role, created_by_user_id, status
  )
  VALUES (
    p_listing_id, v_buyer_biz_id, p_offered_quantity, v_listing.unit, trim(p_price_basis),
    p_offered_price_per_unit, 'INR', trim(p_terms), now() + make_interval(hours => p_validity_hours),
    'buyer', v_uid, 'submitted'
  )
  RETURNING * INTO v_offer;

  INSERT INTO public.offer_revisions (
    offer_id, revision_number, offered_quantity, unit, price_basis,
    offered_price_per_unit, currency, terms, expires_at,
    created_by_role, created_by_user_id, status
  )
  VALUES (
    v_offer.id, 1, v_offer.offered_quantity, v_offer.unit, v_offer.price_basis,
    v_offer.offered_price_per_unit, 'INR', v_offer.terms, v_offer.expires_at,
    'buyer', v_uid, 'submitted'
  );

  PERFORM public._write_history_and_audit(
    'offer', v_offer.id, NULL, 'submitted',
    'buyer', 'submit_offer', 'Buyer submitted private offer'
  );
  PERFORM public._notify_business_members(
    v_listing.seller_business_id,
    'New Private Offer Received',
    'An approved industrial buyer offered for ' || v_offer.offered_quantity || ' ' || v_offer.unit || '.',
    'offer',
    'offer',
    v_offer.id
  );

  RETURN v_offer;
END;
$$;

-- ============================================================
-- 3. Central Governed Transition Matrix RPC
-- ============================================================

CREATE OR REPLACE FUNCTION public.transition_entity_status(
  p_entity_type TEXT,
  p_entity_id UUID,
  p_target_status TEXT,
  p_reason TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_internal_role TEXT := public.current_internal_role();
  v_actor_role TEXT;
  v_listing public.scrap_listings%ROWTYPE;
  v_offer public.offers%ROWTYPE;
  v_txn public.transactions%ROWTYPE;
  v_job public.transport_jobs%ROWTYPE;
  v_seller_biz public.businesses%ROWTYPE;
  v_buyer_biz public.businesses%ROWTYPE;
  v_counter_offer public.offers%ROWTYPE;
  v_new_qty NUMERIC;
  v_new_price NUMERIC;
  v_new_terms TEXT;
  v_rev_num INT;
  v_txn_ref TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  PERFORM set_config('scrapio.allow_governed_write', 'true', true);

  -- -------------------- LISTING --------------------
  IF p_entity_type = 'listing' THEN
    SELECT * INTO v_listing FROM public.scrap_listings WHERE id = p_entity_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Listing not found.'; END IF;

    IF v_internal_role = 'admin' THEN
      v_actor_role := 'admin';
    ELSIF public.is_business_member(v_listing.seller_business_id, 'seller') THEN
      v_actor_role := 'seller';
    ELSE
      RAISE EXCEPTION 'Not authorized to transition this listing.';
    END IF;

    -- Transition matrix matching stateMachine.ts
    IF NOT (
      (v_listing.status = 'draft' AND p_target_status IN ('submitted', 'closed')) OR
      (v_listing.status = 'submitted' AND p_target_status IN ('under_review', 'changes_requested', 'closed')) OR
      (v_listing.status = 'under_review' AND p_target_status IN ('approved', 'changes_requested', 'rejected')) OR
      (v_listing.status = 'approved' AND p_target_status IN ('matched', 'closed')) OR
      (v_listing.status = 'changes_requested' AND p_target_status IN ('submitted', 'closed')) OR
      (v_listing.status = 'matched' AND p_target_status = 'closed')
    ) THEN
      RAISE EXCEPTION 'Invalid listing transition from % to %.', v_listing.status, p_target_status;
    END IF;

    IF v_actor_role = 'seller' AND NOT (
      (v_listing.status = 'draft' AND p_target_status = 'submitted') OR
      (v_listing.status = 'changes_requested' AND p_target_status = 'submitted') OR
      p_target_status = 'closed'
    ) THEN
      RAISE EXCEPTION 'Sellers cannot transition listing from % to %.', v_listing.status, p_target_status;
    END IF;

    IF p_target_status = 'submitted' AND NOT public.is_business_approved(v_listing.seller_business_id) THEN
      RAISE EXCEPTION 'Business verification must be approved before submitting listings.';
    END IF;

    UPDATE public.scrap_listings
    SET status = p_target_status,
        moderation_notes = COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), moderation_notes)
    WHERE id = p_entity_id;

    PERFORM public._write_history_and_audit(
      'listing', p_entity_id, v_listing.status, p_target_status,
      v_actor_role, 'transition_listing', p_reason, p_metadata
    );

    PERFORM public._notify_business_members(
      v_listing.seller_business_id,
      'Listing Status: ' || replace(upper(p_target_status), '_', ' '),
      v_listing.title || ' moved to ' || p_target_status || '.',
      'listing',
      'listing',
      v_listing.id
    );

    RETURN jsonb_build_object('entity_type', 'listing', 'id', p_entity_id, 'status', p_target_status);

  -- -------------------- OFFER --------------------
  ELSIF p_entity_type = 'offer' THEN
    SELECT * INTO v_offer FROM public.offers WHERE id = p_entity_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Offer not found.'; END IF;

    SELECT * INTO v_listing FROM public.scrap_listings WHERE id = v_offer.listing_id FOR UPDATE;

    IF v_internal_role = 'admin' THEN
      v_actor_role := 'admin';
    ELSIF public.is_business_member(v_listing.seller_business_id, 'seller') THEN
      v_actor_role := 'seller';
    ELSIF public.is_business_member(v_offer.buyer_business_id, 'buyer') THEN
      v_actor_role := 'buyer';
    ELSE
      RAISE EXCEPTION 'Not authorized to transition this offer.';
    END IF;

    IF v_offer.status NOT IN ('submitted', 'under_review', 'countered') THEN
      RAISE EXCEPTION 'Offer in terminal status % cannot be transitioned.', v_offer.status;
    END IF;

    IF p_target_status NOT IN ('under_review', 'accepted', 'rejected', 'countered', 'withdrawn', 'expired') THEN
      RAISE EXCEPTION 'Invalid target offer status: %', p_target_status;
    END IF;

    IF v_actor_role = 'buyer' AND p_target_status NOT IN ('withdrawn', 'countered', 'accepted', 'rejected') THEN
      RAISE EXCEPTION 'Buyer cannot transition offer to %.', p_target_status;
    END IF;
    IF v_actor_role = 'seller' AND p_target_status NOT IN ('accepted', 'rejected', 'countered') THEN
      RAISE EXCEPTION 'Seller cannot transition offer to %.', p_target_status;
    END IF;

    -- Prevent same side from accepting its own counter-offer unless admin
    IF p_target_status = 'accepted' AND v_actor_role IN ('buyer', 'seller') AND v_offer.created_by_role = v_actor_role THEN
      RAISE EXCEPTION 'You cannot accept your own offer or counter-offer.';
    END IF;

    -- Server-side expiry enforcement
    IF p_target_status = 'accepted' AND v_offer.expires_at <= now() THEN
      UPDATE public.offers SET status = 'expired' WHERE id = v_offer.id;
      RAISE EXCEPTION 'This offer has expired and cannot be accepted.';
    END IF;

    IF p_target_status = 'accepted' THEN
      IF v_listing.status <> 'approved' THEN
        RAISE EXCEPTION 'Parent listing is not open for acceptance (status: %).', v_listing.status;
      END IF;
      IF v_listing.expires_at <= now() THEN
        RAISE EXCEPTION 'Parent listing has expired.';
      END IF;
      IF v_listing.remaining_quantity < v_offer.offered_quantity THEN
        RAISE EXCEPTION 'Insufficient remaining quantity (% available, % requested).',
          v_listing.remaining_quantity, v_offer.offered_quantity;
      END IF;

      -- Atomic quantity reservation & listing status update
      UPDATE public.scrap_listings
      SET remaining_quantity = remaining_quantity - v_offer.offered_quantity,
          committed_quantity = committed_quantity + v_offer.offered_quantity,
          status = CASE
            WHEN (remaining_quantity - v_offer.offered_quantity) = 0 THEN 'matched'
            ELSE 'approved'
          END
      WHERE id = v_listing.id;

      UPDATE public.offers SET status = 'accepted' WHERE id = v_offer.id;

      v_txn_ref := 'SCR-' || to_char(now(), 'YYYY') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

      INSERT INTO public.transactions (
        reference_code, listing_id, offer_id, seller_business_id, buyer_business_id,
        quantity, unit, agreed_rate_per_unit, currency, status
      )
      VALUES (
        v_txn_ref, v_listing.id, v_offer.id, v_listing.seller_business_id, v_offer.buyer_business_id,
        v_offer.offered_quantity, v_offer.unit, v_offer.offered_price_per_unit, 'INR', 'pending_confirmation'
      )
      RETURNING * INTO v_txn;

      -- Default inactive_config deal_charges placeholders (no hardcoded percentages)
      INSERT INTO public.deal_charges (transaction_id, charge_type, label, payer, status)
      VALUES
        (v_txn.id, 'commission', 'SCRAPIO Service Fee / Commission', 'pending_policy', 'inactive_config'),
        (v_txn.id, 'transport', 'SCRAPIO-Coordinated Transport Charge', 'pending_policy', 'inactive_config');

      PERFORM public._write_history_and_audit(
        'offer', v_offer.id, v_offer.status, 'accepted',
        v_actor_role, 'accept_offer', p_reason,
        jsonb_build_object('transaction_id', v_txn.id, 'reference_code', v_txn.reference_code)
      );
      PERFORM public._write_history_and_audit(
        'transaction', v_txn.id, NULL, 'pending_confirmation',
        v_actor_role, 'create_transaction', 'Created upon offer acceptance'
      );

      PERFORM public._notify_business_members(
        v_offer.buyer_business_id,
        'Offer Accepted (' || v_txn.reference_code || ')',
        'Offer accepted for ' || v_txn.quantity || ' ' || v_txn.unit || '. Awaiting SCRAPIO admin confirmation.',
        'transaction',
        'transaction',
        v_txn.id
      );
      PERFORM public._notify_internal_staff(
        'Deal Pending Confirmation (' || v_txn.reference_code || ')',
        'Offer accepted for ' || v_txn.quantity || ' ' || v_txn.unit || '. Confirm deal & transport.',
        'transaction',
        'transaction',
        v_txn.id
      );

      RETURN jsonb_build_object(
        'entity_type', 'offer',
        'id', v_offer.id,
        'status', 'accepted',
        'transaction_id', v_txn.id,
        'reference_code', v_txn.reference_code
      );

    ELSIF p_target_status = 'countered' THEN
      v_new_qty := COALESCE((p_metadata ->> 'offered_quantity')::NUMERIC, v_offer.offered_quantity);
      v_new_price := COALESCE((p_metadata ->> 'offered_price_per_unit')::NUMERIC, v_offer.offered_price_per_unit);
      v_new_terms := COALESCE(NULLIF(trim(p_metadata ->> 'terms'), ''), v_offer.terms);

      IF v_new_qty <= 0 OR v_new_qty > v_listing.remaining_quantity THEN
        RAISE EXCEPTION 'Counter-offer quantity must be > 0 and <= remaining quantity (%).', v_listing.remaining_quantity;
      END IF;

      UPDATE public.offers SET status = 'countered' WHERE id = v_offer.id;

      INSERT INTO public.offers (
        listing_id, buyer_business_id, offered_quantity, unit, price_basis,
        offered_price_per_unit, currency, terms, expires_at,
        created_by_role, created_by_user_id, previous_offer_id, status
      )
      VALUES (
        v_offer.listing_id, v_offer.buyer_business_id, v_new_qty, v_offer.unit, v_offer.price_basis,
        v_new_price, 'INR', v_new_terms, now() + interval '48 hours',
        CASE WHEN v_actor_role = 'seller' THEN 'seller' ELSE 'buyer' END,
        v_uid, v_offer.id, 'submitted'
      )
      RETURNING * INTO v_counter_offer;

      SELECT COALESCE(MAX(revision_number), 0) + 1 INTO v_rev_num
      FROM public.offer_revisions WHERE offer_id = v_offer.id;

      INSERT INTO public.offer_revisions (
        offer_id, revision_number, offered_quantity, unit, price_basis,
        offered_price_per_unit, currency, terms, expires_at,
        created_by_role, created_by_user_id, status
      )
      VALUES (
        v_counter_offer.id, v_rev_num, v_counter_offer.offered_quantity, v_counter_offer.unit,
        v_counter_offer.price_basis, v_counter_offer.offered_price_per_unit, 'INR',
        v_counter_offer.terms, v_counter_offer.expires_at, v_actor_role, v_uid, 'submitted'
      );

      PERFORM public._write_history_and_audit(
        'offer', v_offer.id, v_offer.status, 'countered',
        v_actor_role, 'counter_offer', p_reason,
        jsonb_build_object('new_offer_id', v_counter_offer.id)
      );

      RETURN jsonb_build_object(
        'entity_type', 'offer',
        'id', v_offer.id,
        'status', 'countered',
        'new_offer_id', v_counter_offer.id
      );

    ELSE
      UPDATE public.offers SET status = p_target_status WHERE id = v_offer.id;
      PERFORM public._write_history_and_audit(
        'offer', v_offer.id, v_offer.status, p_target_status,
        v_actor_role, 'transition_offer', p_reason, p_metadata
      );
      RETURN jsonb_build_object('entity_type', 'offer', 'id', v_offer.id, 'status', p_target_status);
    END IF;

  -- -------------------- TRANSACTION --------------------
  ELSIF p_entity_type = 'transaction' THEN
    IF v_internal_role IS NULL OR v_internal_role NOT IN ('admin', 'operations') THEN
      RAISE EXCEPTION 'Only SCRAPIO admin or operations can transition transactions.';
    END IF;
    v_actor_role := v_internal_role;

    SELECT * INTO v_txn FROM public.transactions WHERE id = p_entity_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found.'; END IF;

    IF NOT (
      (v_txn.status = 'pending_confirmation' AND p_target_status IN ('confirmed', 'cancelled')) OR
      (v_txn.status = 'confirmed' AND p_target_status IN ('transport_planning', 'cancelled', 'disputed')) OR
      (v_txn.status = 'transport_planning' AND p_target_status IN ('pickup_scheduled', 'cancelled', 'disputed')) OR
      (v_txn.status = 'pickup_scheduled' AND p_target_status IN ('picked_up', 'cancelled', 'disputed')) OR
      (v_txn.status = 'picked_up' AND p_target_status IN ('in_transit', 'disputed')) OR
      (v_txn.status = 'in_transit' AND p_target_status IN ('delivered', 'disputed')) OR
      (v_txn.status = 'delivered' AND p_target_status IN ('verification_pending', 'disputed')) OR
      (v_txn.status = 'verification_pending' AND p_target_status IN ('settlement_pending', 'disputed')) OR
      (v_txn.status = 'settlement_pending' AND p_target_status IN ('completed', 'disputed')) OR
      (v_txn.status = 'disputed' AND p_target_status IN ('verification_pending', 'settlement_pending', 'cancelled'))
    ) THEN
      RAISE EXCEPTION 'Invalid transaction transition from % to %.', v_txn.status, p_target_status;
    END IF;

    IF v_actor_role = 'operations' AND p_target_status NOT IN (
      'transport_planning', 'pickup_scheduled', 'picked_up', 'in_transit', 'delivered', 'verification_pending'
    ) THEN
      RAISE EXCEPTION 'Operations role cannot transition transaction to %.', p_target_status;
    END IF;

    UPDATE public.transactions
    SET status = p_target_status,
        confirmed_by = CASE WHEN p_target_status = 'confirmed' THEN v_uid ELSE confirmed_by END,
        confirmed_at = CASE WHEN p_target_status = 'confirmed' THEN now() ELSE confirmed_at END
    WHERE id = p_entity_id;

    -- Auto-create transport_jobs row on confirmation or transport_planning if missing
    IF p_target_status IN ('confirmed', 'transport_planning') THEN
      SELECT * INTO v_seller_biz FROM public.businesses WHERE id = v_txn.seller_business_id;
      SELECT * INTO v_buyer_biz FROM public.businesses WHERE id = v_txn.buyer_business_id;

      INSERT INTO public.transport_jobs (
        transaction_id, pickup_address_snapshot, delivery_address_snapshot, status, assigned_ops_user_id
      )
      VALUES (
        v_txn.id,
        COALESCE(NULLIF(v_seller_biz.exact_address, ''), v_seller_biz.region_label),
        COALESCE(NULLIF(v_buyer_biz.exact_address, ''), v_buyer_biz.region_label),
        'planning',
        v_uid
      )
      ON CONFLICT (transaction_id) DO NOTHING;
    END IF;

    -- Release committed quantity back if cancelled
    IF p_target_status = 'cancelled' THEN
      UPDATE public.scrap_listings
      SET committed_quantity = GREATEST(0, committed_quantity - v_txn.quantity),
          remaining_quantity = remaining_quantity + v_txn.quantity,
          status = CASE WHEN status = 'matched' THEN 'approved' ELSE status END
      WHERE id = v_txn.listing_id;
    END IF;

    PERFORM public._write_history_and_audit(
      'transaction', p_entity_id, v_txn.status, p_target_status,
      v_actor_role, 'transition_transaction', p_reason, p_metadata
    );
    PERFORM public._notify_business_members(
      v_txn.seller_business_id,
      'Deal Update: ' || v_txn.reference_code,
      'Transaction moved to ' || replace(p_target_status, '_', ' ') || '.',
      'transaction',
      'transaction',
      v_txn.id
    );
    PERFORM public._notify_business_members(
      v_txn.buyer_business_id,
      'Deal Update: ' || v_txn.reference_code,
      'Transaction moved to ' || replace(p_target_status, '_', ' ') || '.',
      'transaction',
      'transaction',
      v_txn.id
    );

    RETURN jsonb_build_object('entity_type', 'transaction', 'id', p_entity_id, 'status', p_target_status);

  -- -------------------- TRANSPORT --------------------
  ELSIF p_entity_type = 'transport' THEN
    IF v_internal_role IS NULL OR v_internal_role NOT IN ('admin', 'operations') THEN
      RAISE EXCEPTION 'Only SCRAPIO admin or operations can update transport status.';
    END IF;
    v_actor_role := v_internal_role;

    SELECT * INTO v_job FROM public.transport_jobs WHERE id = p_entity_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Transport job not found.'; END IF;

    IF NOT (
      (v_job.status = 'planning' AND p_target_status IN ('scheduled', 'cancelled')) OR
      (v_job.status = 'scheduled' AND p_target_status IN ('pickup_in_progress', 'delayed', 'cancelled')) OR
      (v_job.status = 'pickup_in_progress' AND p_target_status IN ('picked_up', 'delayed', 'cancelled')) OR
      (v_job.status = 'picked_up' AND p_target_status IN ('in_transit', 'delayed')) OR
      (v_job.status = 'in_transit' AND p_target_status IN ('delivered', 'delayed')) OR
      (v_job.status = 'delayed' AND p_target_status IN ('scheduled', 'pickup_in_progress', 'in_transit', 'delivered', 'cancelled'))
    ) THEN
      RAISE EXCEPTION 'Invalid transport transition from % to %.', v_job.status, p_target_status;
    END IF;

    UPDATE public.transport_jobs
    SET status = p_target_status,
        planned_pickup_window = COALESCE(NULLIF(trim(p_metadata ->> 'planned_pickup_window'), ''), planned_pickup_window),
        internal_vehicle_arrangement = COALESCE(NULLIF(trim(p_metadata ->> 'internal_vehicle_arrangement'), ''), internal_vehicle_arrangement),
        delay_or_exception_notes = COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), delay_or_exception_notes)
    WHERE id = p_entity_id;

    -- Sync parent transaction milestone when transport reaches pickup/transit/delivered
    SELECT * INTO v_txn FROM public.transactions WHERE id = v_job.transaction_id FOR UPDATE;
    IF p_target_status = 'scheduled' AND v_txn.status IN ('confirmed', 'transport_planning') THEN
      UPDATE public.transactions SET status = 'pickup_scheduled' WHERE id = v_txn.id;
    ELSIF p_target_status = 'picked_up' AND v_txn.status IN ('pickup_scheduled', 'transport_planning', 'confirmed') THEN
      UPDATE public.transactions SET status = 'picked_up' WHERE id = v_txn.id;
    ELSIF p_target_status = 'in_transit' AND v_txn.status IN ('picked_up', 'pickup_scheduled') THEN
      UPDATE public.transactions SET status = 'in_transit' WHERE id = v_txn.id;
    ELSIF p_target_status = 'delivered' AND v_txn.status IN ('in_transit', 'picked_up') THEN
      UPDATE public.transactions SET status = 'delivered' WHERE id = v_txn.id;
    END IF;

    PERFORM public._write_history_and_audit(
      'transport', p_entity_id, v_job.status, p_target_status,
      v_actor_role, 'transition_transport', p_reason, p_metadata
    );
    PERFORM public._notify_business_members(
      v_txn.seller_business_id,
      'Transport Update: ' || v_txn.reference_code,
      'SCRAPIO transport status is now ' || replace(p_target_status, '_', ' ') || '.',
      'transport',
      'transaction',
      v_txn.id
    );
    PERFORM public._notify_business_members(
      v_txn.buyer_business_id,
      'Transport Update: ' || v_txn.reference_code,
      'SCRAPIO transport status is now ' || replace(p_target_status, '_', ' ') || '.',
      'transport',
      'transaction',
      v_txn.id
    );

    RETURN jsonb_build_object('entity_type', 'transport', 'id', p_entity_id, 'status', p_target_status);
  ELSE
    RAISE EXCEPTION 'Unsupported entity_type: %', p_entity_type;
  END IF;
END;
$$;

-- ============================================================
-- 4. Masked Discovery & Staged Contact Disclosure RPCs
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_approved_listings_public()
RETURNS TABLE (
  id UUID,
  seller_business_id UUID,
  seller_public_label TEXT,
  category_id UUID,
  category_name TEXT,
  title TEXT,
  description TEXT,
  grade_or_condition TEXT,
  original_quantity NUMERIC,
  reserved_quantity NUMERIC,
  committed_quantity NUMERIC,
  remaining_quantity NUMERIC,
  unit TEXT,
  broad_location TEXT,
  availability_window TEXT,
  expires_at TIMESTAMPTZ,
  status TEXT,
  photo_count BIGINT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    sl.id,
    sl.seller_business_id,
    'Verified ' || initcap(replace(b.business_type, '_', ' ')) || ' #' || upper(substr(b.id::text, 1, 6)) AS seller_public_label,
    sl.category_id,
    sc.name AS category_name,
    sl.title,
    sl.description,
    sl.grade_or_condition,
    sl.original_quantity,
    sl.reserved_quantity,
    sl.committed_quantity,
    sl.remaining_quantity,
    sl.unit,
    sl.broad_location,
    sl.availability_window,
    sl.expires_at,
    sl.status,
    (SELECT COUNT(*) FROM public.scrap_media sm WHERE sm.listing_id = sl.id) AS photo_count,
    sl.created_at
  FROM public.scrap_listings sl
  JOIN public.businesses b ON b.id = sl.seller_business_id
  JOIN public.scrap_categories sc ON sc.id = sl.category_id
  WHERE sl.status = 'approved'
    AND sl.expires_at > now()
    AND b.verification_status = 'approved'
    AND (
      public.is_internal_staff()
      OR public.is_business_member(sl.seller_business_id, 'seller')
      OR EXISTS (
        SELECT 1
        FROM public.business_members bm
        JOIN public.businesses buyer_biz ON buyer_biz.id = bm.business_id
        WHERE bm.user_id = auth.uid()
          AND bm.status = 'active'
          AND bm.member_role = 'buyer'
          AND buyer_biz.verification_status = 'approved'
      )
    )
  ORDER BY sl.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_disclosed_counterparty_contact(
  p_transaction_id UUID,
  p_break_glass_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_txn public.transactions%ROWTYPE;
  v_target_biz_id UUID;
  v_target_biz public.businesses%ROWTYPE;
  v_is_staff BOOLEAN := public.is_internal_staff();
  v_is_break_glass BOOLEAN := FALSE;
  v_reason TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;

  SELECT * INTO v_txn FROM public.transactions WHERE id = p_transaction_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaction not found.';
  END IF;

  IF v_is_staff THEN
    IF NULLIF(trim(COALESCE(p_break_glass_reason, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Staff break-glass contact read requires a reason.';
    END IF;
    v_is_break_glass := TRUE;
    v_reason := trim(p_break_glass_reason);
    v_target_biz_id := v_txn.seller_business_id;
  ELSE
    IF v_txn.status NOT IN (
      'confirmed', 'transport_planning', 'pickup_scheduled', 'picked_up',
      'in_transit', 'delivered', 'verification_pending', 'settlement_pending', 'completed'
    ) THEN
      RAISE EXCEPTION 'Counterparty contact remains masked until transaction is confirmed.';
    END IF;

    IF public.is_business_member(v_txn.buyer_business_id) THEN
      v_target_biz_id := v_txn.seller_business_id;
    ELSIF public.is_business_member(v_txn.seller_business_id) THEN
      v_target_biz_id := v_txn.buyer_business_id;
    ELSE
      RAISE EXCEPTION 'Not authorized for this transaction.';
    END IF;
    v_reason := 'Post-confirmation operational coordination';
  END IF;

  SELECT * INTO v_target_biz FROM public.businesses WHERE id = v_target_biz_id;

  INSERT INTO public.contact_disclosure_logs (
    transaction_id, disclosed_business_id, recipient_user_id,
    disclosed_fields, reason, is_break_glass
  )
  VALUES (
    v_txn.id, v_target_biz.id, v_uid,
    ARRAY['display_name', 'exact_address', 'primary_contact_phone', 'primary_contact_email'],
    v_reason, v_is_break_glass
  );

  IF v_is_break_glass THEN
    INSERT INTO public.audit_logs (
      actor_user_id, actor_role, action, entity_type, entity_id, reason
    )
    VALUES (
      v_uid, public.current_internal_role(), 'break_glass_contact_read', 'transaction', v_txn.id, v_reason
    );
  END IF;

  RETURN jsonb_build_object(
    'transaction_id', v_txn.id,
    'business_id', v_target_biz.id,
    'display_name', v_target_biz.display_name,
    'legal_name', v_target_biz.legal_name,
    'exact_address', v_target_biz.exact_address,
    'primary_contact_phone', v_target_biz.primary_contact_phone,
    'primary_contact_email', v_target_biz.primary_contact_email
  );
END;
$$;

-- ============================================================
-- 5. Operations, Weighment, Delivery, Tax & Finance RPCs
-- ============================================================

CREATE OR REPLACE FUNCTION public.record_weighment(
  p_transaction_id UUID,
  p_net_weight NUMERIC,
  p_unit TEXT,
  p_source_type TEXT,
  p_gross_weight NUMERIC DEFAULT NULL,
  p_tare_weight NUMERIC DEFAULT NULL,
  p_evidence_storage_path TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL
)
RETURNS public.weighment_records
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job_id UUID;
  v_rec public.weighment_records%ROWTYPE;
BEGIN
  IF NOT public.is_internal_staff() THEN
    RAISE EXCEPTION 'Only SCRAPIO staff can record verified weighment records.';
  END IF;

  SELECT id INTO v_job_id FROM public.transport_jobs WHERE transaction_id = p_transaction_id;

  INSERT INTO public.weighment_records (
    transaction_id, transport_job_id, gross_weight, tare_weight, net_weight,
    unit, source_type, evidence_storage_path, notes, recorded_by
  )
  VALUES (
    p_transaction_id, v_job_id, p_gross_weight, p_tare_weight, p_net_weight,
    p_unit, p_source_type, p_evidence_storage_path, p_notes, auth.uid()
  )
  RETURNING * INTO v_rec;

  RETURN v_rec;
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_delivery(
  p_transaction_id UUID,
  p_receiver_name TEXT,
  p_condition_notes TEXT DEFAULT NULL,
  p_evidence_storage_path TEXT DEFAULT NULL
)
RETURNS public.delivery_confirmations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job_id UUID;
  v_conf public.delivery_confirmations%ROWTYPE;
BEGIN
  IF NOT public.is_internal_staff() THEN
    RAISE EXCEPTION 'Only SCRAPIO staff can record delivery confirmations.';
  END IF;

  SELECT id INTO v_job_id FROM public.transport_jobs WHERE transaction_id = p_transaction_id;

  INSERT INTO public.delivery_confirmations (
    transaction_id, transport_job_id, receiver_name, condition_notes, evidence_storage_path, confirmed_by
  )
  VALUES (
    p_transaction_id, v_job_id, trim(p_receiver_name), p_condition_notes, p_evidence_storage_path, auth.uid()
  )
  ON CONFLICT (transaction_id) DO UPDATE
    SET receiver_name = EXCLUDED.receiver_name,
        condition_notes = EXCLUDED.condition_notes,
        evidence_storage_path = COALESCE(EXCLUDED.evidence_storage_path, public.delivery_confirmations.evidence_storage_path),
        confirmed_by = auth.uid(),
        delivered_at = now()
  RETURNING * INTO v_conf;

  IF v_job_id IS NOT NULL THEN
    PERFORM public.transition_entity_status('transport', v_job_id, 'delivered', 'Delivery confirmed by ' || trim(p_receiver_name));
  END IF;

  RETURN v_conf;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_deal_charges(p_transaction_id UUID)
RETURNS SETOF public.deal_charges
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_internal_staff() THEN
    RAISE EXCEPTION 'Access denied: internal_partner_cost is restricted to SCRAPIO admin/finance.';
  END IF;
  RETURN QUERY SELECT * FROM public.deal_charges WHERE transaction_id = p_transaction_id ORDER BY created_at ASC;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_deal_charge(
  p_transaction_id UUID,
  p_charge_type TEXT,
  p_label TEXT,
  p_calculation_basis TEXT,
  p_rate_or_formula TEXT,
  p_quoted_amount NUMERIC,
  p_final_amount NUMERIC,
  p_payer TEXT,
  p_internal_partner_cost NUMERIC,
  p_status TEXT
)
RETURNS public.deal_charges
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.deal_charges%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only SCRAPIO admins can configure deal charges.';
  END IF;

  INSERT INTO public.deal_charges (
    transaction_id, charge_type, label, calculation_basis, rate_or_formula,
    quoted_amount, final_amount, payer, billing_party, internal_partner_cost, status
  )
  VALUES (
    p_transaction_id, p_charge_type, p_label, p_calculation_basis, p_rate_or_formula,
    p_quoted_amount, p_final_amount, p_payer, p_payer, p_internal_partner_cost, p_status
  )
  RETURNING * INTO v_row;

  INSERT INTO public.audit_logs (
    actor_user_id, actor_role, action, entity_type, entity_id, after_state
  )
  VALUES (
    auth.uid(), 'admin', 'upsert_deal_charge', 'deal_charges', v_row.id, to_jsonb(v_row)
  );

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_tax_line(
  p_transaction_id UUID,
  p_material_description TEXT,
  p_hsn_code TEXT,
  p_quantity NUMERIC,
  p_unit TEXT,
  p_taxable_value NUMERIC,
  p_cgst_rate NUMERIC DEFAULT 0,
  p_sgst_rate NUMERIC DEFAULT 0,
  p_igst_rate NUMERIC DEFAULT 0,
  p_tds_tcs_type TEXT DEFAULT 'pending_review',
  p_tds_tcs_rate NUMERIC DEFAULT 0,
  p_tax_treatment_state TEXT DEFAULT 'pending_review'
)
RETURNS public.transaction_tax_lines
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_line public.transaction_tax_lines%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only SCRAPIO admins can edit transaction tax lines.';
  END IF;

  INSERT INTO public.transaction_tax_lines (
    transaction_id, material_description, hsn_code, quantity, unit, taxable_value,
    cgst_rate, cgst_amount, sgst_rate, sgst_amount, igst_rate, igst_amount,
    tds_tcs_type, tds_tcs_rate, tds_tcs_amount, tax_treatment_state, updated_by
  )
  VALUES (
    p_transaction_id, p_material_description, p_hsn_code, p_quantity, p_unit, p_taxable_value,
    p_cgst_rate, round(p_taxable_value * p_cgst_rate / 100.0, 2),
    p_sgst_rate, round(p_taxable_value * p_sgst_rate / 100.0, 2),
    p_igst_rate, round(p_taxable_value * p_igst_rate / 100.0, 2),
    p_tds_tcs_type, p_tds_tcs_rate, round(p_taxable_value * p_tds_tcs_rate / 100.0, 2),
    p_tax_treatment_state, auth.uid()
  )
  RETURNING * INTO v_line;

  INSERT INTO public.audit_logs (
    actor_user_id, actor_role, action, entity_type, entity_id, after_state
  )
  VALUES (
    auth.uid(), 'admin', 'upsert_tax_line', 'transaction_tax_lines', v_line.id, to_jsonb(v_line)
  );

  RETURN v_line;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_record_invoice(
  p_transaction_id UUID,
  p_invoice_number TEXT,
  p_invoice_date DATE,
  p_invoice_type TEXT,
  p_issuer_party TEXT,
  p_recipient_party TEXT,
  p_taxable_value NUMERIC,
  p_tax_total NUMERIC,
  p_file_storage_path TEXT DEFAULT NULL
)
RETURNS public.invoices
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.invoices%ROWTYPE;
BEGIN
  IF NOT public.is_internal_staff() THEN
    RAISE EXCEPTION 'Only SCRAPIO staff can record invoice metadata.';
  END IF;

  INSERT INTO public.invoices (
    transaction_id, invoice_number, invoice_date, invoice_type,
    issuer_party, recipient_party, taxable_value, tax_total, grand_total,
    file_storage_path, created_by
  )
  VALUES (
    p_transaction_id, trim(p_invoice_number), p_invoice_date, p_invoice_type,
    p_issuer_party, p_recipient_party, p_taxable_value, p_tax_total, p_taxable_value + p_tax_total,
    p_file_storage_path, auth.uid()
  )
  RETURNING * INTO v_inv;

  RETURN v_inv;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_record_eway_bill(
  p_transaction_id UUID,
  p_eway_bill_number TEXT,
  p_valid_until TIMESTAMPTZ DEFAULT NULL,
  p_transporter_details TEXT DEFAULT '',
  p_vehicle_number TEXT DEFAULT '',
  p_file_storage_path TEXT DEFAULT NULL
)
RETURNS public.eway_bills
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ewb public.eway_bills%ROWTYPE;
BEGIN
  IF NOT public.is_internal_staff() THEN
    RAISE EXCEPTION 'Only SCRAPIO staff can record e-way bills.';
  END IF;

  INSERT INTO public.eway_bills (
    transaction_id, eway_bill_number, valid_until, transporter_details,
    vehicle_number, file_storage_path, created_by
  )
  VALUES (
    p_transaction_id, trim(p_eway_bill_number), p_valid_until, p_transporter_details,
    p_vehicle_number, p_file_storage_path, auth.uid()
  )
  RETURNING * INTO v_ewb;

  RETURN v_ewb;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_record_settlement(
  p_transaction_id UUID,
  p_amount_due NUMERIC,
  p_payment_reference TEXT,
  p_status TEXT
)
RETURNS public.settlements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.settlements%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only SCRAPIO admins can record settlement status.';
  END IF;

  INSERT INTO public.settlements (
    transaction_id, amount_due, payment_reference, status,
    settled_at, recorded_by
  )
  VALUES (
    p_transaction_id, p_amount_due, p_payment_reference, p_status,
    CASE WHEN p_status = 'settled' THEN now() ELSE NULL END, auth.uid()
  )
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.expire_stale_offers_and_listings()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_expired_offers INT;
  v_closed_listings INT;
BEGIN
  PERFORM set_config('scrapio.allow_governed_write', 'true', true);

  UPDATE public.offers
  SET status = 'expired'
  WHERE status IN ('submitted', 'under_review', 'countered')
    AND expires_at <= now();
  GET DIAGNOSTICS v_expired_offers = ROW_COUNT;

  UPDATE public.scrap_listings
  SET status = 'closed'
  WHERE status = 'approved'
    AND expires_at <= now();
  GET DIAGNOSTICS v_closed_listings = ROW_COUNT;

  RETURN jsonb_build_object(
    'expired_offers', v_expired_offers,
    'closed_listings', v_closed_listings
  );
END;
$$;
