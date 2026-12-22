-- 0009_rpc_views_helpers.sql
-- Additional RPCs supporting frontend screens across Phases 3-8 while preserving strict RLS & masking.

CREATE OR REPLACE FUNCTION public.update_my_locale(p_locale TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required.';
  END IF;
  IF p_locale NOT IN ('en', 'hi', 'gu') THEN
    RAISE EXCEPTION 'Unsupported locale: %', p_locale;
  END IF;
  UPDATE public.profiles SET preferred_locale = p_locale WHERE id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_business_invitation(p_invitation_id UUID)
RETURNS public.business_invitations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_inv public.business_invitations%ROWTYPE;
BEGIN
  SELECT * INTO v_inv FROM public.business_invitations WHERE id = p_invitation_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found.';
  END IF;
  IF NOT public.is_business_member(v_inv.business_id) THEN
    RAISE EXCEPTION 'Not authorized to revoke this invitation.';
  END IF;
  IF v_inv.status <> 'pending' THEN
    RAISE EXCEPTION 'Only pending invitations can be revoked.';
  END IF;
  UPDATE public.business_invitations SET status = 'revoked' WHERE id = p_invitation_id RETURNING * INTO v_inv;
  RETURN v_inv;
END;
$$;

CREATE OR REPLACE FUNCTION public.upsert_business_tax_profile(
  p_business_id UUID,
  p_legal_name TEXT,
  p_billing_address TEXT,
  p_gstin TEXT DEFAULT NULL
)
RETURNS public.business_tax_profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_gstin TEXT := NULLIF(upper(trim(COALESCE(p_gstin, ''))), '');
  v_row public.business_tax_profiles%ROWTYPE;
BEGIN
  IF NOT (public.is_business_member(p_business_id) OR public.is_admin()) THEN
    RAISE EXCEPTION 'Not authorized to update this business tax profile.';
  END IF;
  IF v_clean_gstin IS NOT NULL AND v_clean_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$' THEN
    RAISE EXCEPTION 'Invalid 15-character GSTIN format.';
  END IF;

  INSERT INTO public.business_tax_profiles (
    business_id, legal_name, billing_address, gstin, review_state, version, updated_by
  )
  VALUES (
    p_business_id, trim(p_legal_name), trim(p_billing_address), v_clean_gstin, 'pending_review', 1, auth.uid()
  )
  ON CONFLICT (business_id) DO UPDATE
    SET legal_name = EXCLUDED.legal_name,
        billing_address = EXCLUDED.billing_address,
        gstin = EXCLUDED.gstin,
        review_state = 'pending_review',
        version = public.business_tax_profiles.version + 1,
        updated_by = auth.uid()
  RETURNING * INTO v_row;

  INSERT INTO public.audit_logs (
    actor_user_id, actor_role, action, entity_type, entity_id, after_state
  )
  VALUES (
    auth.uid(),
    COALESCE(public.current_internal_role(), 'member'),
    'upsert_business_tax_profile',
    'business_tax_profiles',
    v_row.id,
    to_jsonb(v_row)
  );

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_listing_offers_masked(p_listing_id UUID)
RETURNS TABLE (
  id UUID,
  listing_id UUID,
  listing_title TEXT,
  buyer_business_id UUID,
  buyer_public_label TEXT,
  offered_quantity NUMERIC,
  unit TEXT,
  price_basis TEXT,
  offered_price_per_unit NUMERIC,
  currency TEXT,
  terms TEXT,
  expires_at TIMESTAMPTZ,
  created_by_role TEXT,
  previous_offer_id UUID,
  status TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    o.id,
    o.listing_id,
    sl.title AS listing_title,
    o.buyer_business_id,
    'Verified Industrial Buyer #' || upper(substr(b.id::text, 1, 6)) AS buyer_public_label,
    o.offered_quantity,
    o.unit,
    o.price_basis,
    o.offered_price_per_unit,
    o.currency,
    o.terms,
    o.expires_at,
    o.created_by_role,
    o.previous_offer_id,
    o.status,
    o.created_at
  FROM public.offers o
  JOIN public.scrap_listings sl ON sl.id = o.listing_id
  JOIN public.businesses b ON b.id = o.buyer_business_id
  WHERE o.listing_id = p_listing_id
    AND (
      public.is_internal_staff()
      OR public.is_business_member(sl.seller_business_id, 'seller')
      OR public.is_business_member(o.buyer_business_id, 'buyer')
    )
  ORDER BY o.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_my_offers_buyer()
RETURNS TABLE (
  id UUID,
  listing_id UUID,
  listing_title TEXT,
  buyer_business_id UUID,
  buyer_public_label TEXT,
  offered_quantity NUMERIC,
  unit TEXT,
  price_basis TEXT,
  offered_price_per_unit NUMERIC,
  currency TEXT,
  terms TEXT,
  expires_at TIMESTAMPTZ,
  created_by_role TEXT,
  previous_offer_id UUID,
  status TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    o.id,
    o.listing_id,
    sl.title AS listing_title,
    o.buyer_business_id,
    'Verified Industrial Buyer #' || upper(substr(o.buyer_business_id::text, 1, 6)) AS buyer_public_label,
    o.offered_quantity,
    o.unit,
    o.price_basis,
    o.offered_price_per_unit,
    o.currency,
    o.terms,
    o.expires_at,
    o.created_by_role,
    o.previous_offer_id,
    o.status,
    o.created_at
  FROM public.offers o
  JOIN public.scrap_listings sl ON sl.id = o.listing_id
  WHERE public.is_business_member(o.buyer_business_id, 'buyer')
  ORDER BY o.created_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.get_transactions_overview()
RETURNS TABLE (
  id UUID,
  reference_code TEXT,
  listing_id UUID,
  material_summary TEXT,
  seller_label TEXT,
  buyer_label TEXT,
  quantity NUMERIC,
  unit TEXT,
  agreed_rate_per_unit NUMERIC,
  currency TEXT,
  status TEXT,
  transport_job_id UUID,
  transport_status TEXT,
  planned_pickup_window TEXT,
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  hsn_code TEXT,
  tax_treatment_state TEXT,
  invoice_number TEXT,
  eway_bill_number TEXT,
  weighment_net_weight NUMERIC,
  weighment_unit TEXT,
  settlement_status TEXT,
  charges JSONB,
  contact_disclosed BOOLEAN,
  updated_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.id,
    t.reference_code,
    t.listing_id,
    sl.title AS material_summary,
    CASE
      WHEN public.is_internal_staff() OR t.status IN ('confirmed','transport_planning','pickup_scheduled','picked_up','in_transit','delivered','verification_pending','settlement_pending','completed')
        THEN sb.display_name
      ELSE 'Verified Seller #' || upper(substr(sb.id::text, 1, 6))
    END AS seller_label,
    CASE
      WHEN public.is_internal_staff() OR t.status IN ('confirmed','transport_planning','pickup_scheduled','picked_up','in_transit','delivered','verification_pending','settlement_pending','completed')
        THEN bb.display_name
      ELSE 'Verified Buyer #' || upper(substr(bb.id::text, 1, 6))
    END AS buyer_label,
    t.quantity,
    t.unit,
    t.agreed_rate_per_unit,
    t.currency,
    t.status,
    tj.id AS transport_job_id,
    tj.status AS transport_status,
    tj.planned_pickup_window,
    tj.pickup_lat,
    tj.pickup_lng,
    tj.delivery_lat,
    tj.delivery_lng,
    (SELECT ttl.hsn_code FROM public.transaction_tax_lines ttl WHERE ttl.transaction_id = t.id ORDER BY ttl.created_at DESC LIMIT 1) AS hsn_code,
    COALESCE((SELECT ttl.tax_treatment_state FROM public.transaction_tax_lines ttl WHERE ttl.transaction_id = t.id ORDER BY ttl.created_at DESC LIMIT 1), 'pending_review') AS tax_treatment_state,
    (SELECT inv.invoice_number FROM public.invoices inv WHERE inv.transaction_id = t.id ORDER BY inv.created_at DESC LIMIT 1) AS invoice_number,
    (SELECT eb.eway_bill_number FROM public.eway_bills eb WHERE eb.transaction_id = t.id ORDER BY eb.created_at DESC LIMIT 1) AS eway_bill_number,
    (SELECT wr.net_weight FROM public.weighment_records wr WHERE wr.transaction_id = t.id ORDER BY wr.measured_at DESC LIMIT 1) AS weighment_net_weight,
    (SELECT wr.unit FROM public.weighment_records wr WHERE wr.transaction_id = t.id ORDER BY wr.measured_at DESC LIMIT 1) AS weighment_unit,
    COALESCE((SELECT st.status FROM public.settlements st WHERE st.transaction_id = t.id ORDER BY st.created_at DESC LIMIT 1), 'pending') AS settlement_status,
    -- Never include internal_partner_cost here!
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', dc.id,
            'chargeType', dc.charge_type,
            'label', dc.label,
            'calculationBasis', dc.calculation_basis,
            'quotedAmount', dc.quoted_amount,
            'finalAmount', dc.final_amount,
            'payer', dc.payer,
            'status', dc.status
          )
          ORDER BY dc.created_at ASC
        )
        FROM public.deal_charges dc
        WHERE dc.transaction_id = t.id
      ),
      '[]'::jsonb
    ) AS charges,
    (t.status IN ('confirmed','transport_planning','pickup_scheduled','picked_up','in_transit','delivered','verification_pending','settlement_pending','completed')) AS contact_disclosed,
    t.updated_at
  FROM public.transactions t
  JOIN public.scrap_listings sl ON sl.id = t.listing_id
  JOIN public.businesses sb ON sb.id = t.seller_business_id
  JOIN public.businesses bb ON bb.id = t.buyer_business_id
  LEFT JOIN public.transport_jobs tj ON tj.transaction_id = t.id
  WHERE public.is_internal_staff()
     OR public.is_business_member(t.seller_business_id)
     OR public.is_business_member(t.buyer_business_id)
  ORDER BY t.updated_at DESC;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_transport_coordinates(
  p_transport_job_id UUID,
  p_pickup_lat DOUBLE PRECISION,
  p_pickup_lng DOUBLE PRECISION,
  p_delivery_lat DOUBLE PRECISION,
  p_delivery_lng DOUBLE PRECISION
)
RETURNS public.transport_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job public.transport_jobs%ROWTYPE;
BEGIN
  IF NOT public.is_internal_staff() THEN
    RAISE EXCEPTION 'Only SCRAPIO staff can update transport coordinates.';
  END IF;

  UPDATE public.transport_jobs
  SET pickup_lat = p_pickup_lat,
      pickup_lng = p_pickup_lng,
      delivery_lat = p_delivery_lat,
      delivery_lng = p_delivery_lng
  WHERE id = p_transport_job_id
  RETURNING * INTO v_job;

  RETURN v_job;
END;
$$;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
