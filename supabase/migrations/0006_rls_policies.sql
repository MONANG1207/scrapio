-- 0006_rls_policies.sql
-- Row Level Security across all 27 tables, server-side role helpers,
-- column-level confidentiality (deal_charges.internal_partner_cost, business_invitations.token_hash),
-- and triggers blocking direct client updates to governed status/role/quantity columns.

-- ============================================================
-- 1. Server-derived role & membership helper functions
-- ============================================================

CREATE OR REPLACE FUNCTION public.current_internal_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.internal_role
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.account_state = 'active';
$$;

CREATE OR REPLACE FUNCTION public.is_internal_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_internal_role() IN ('admin', 'operations'), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(public.current_internal_role() = 'admin', FALSE);
$$;

CREATE OR REPLACE FUNCTION public.is_business_member(
  p_business_id UUID,
  p_role TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.business_members bm
    JOIN public.profiles p ON p.id = bm.user_id
    WHERE bm.business_id = p_business_id
      AND bm.user_id = auth.uid()
      AND bm.status = 'active'
      AND p.account_state = 'active'
      AND (p_role IS NULL OR bm.member_role = p_role)
  );
$$;

CREATE OR REPLACE FUNCTION public.is_business_approved(p_business_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.businesses b
    WHERE b.id = p_business_id
      AND b.verification_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_listing_seller(p_listing_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.scrap_listings sl
    WHERE sl.id = p_listing_id
      AND public.is_business_member(sl.seller_business_id, 'seller')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_transaction_party(p_transaction_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.transactions t
    WHERE t.id = p_transaction_id
      AND (
        public.is_business_member(t.seller_business_id)
        OR public.is_business_member(t.buyer_business_id)
      )
  );
$$;

-- ============================================================
-- 2. Block direct client updates to governed columns
-- ============================================================

CREATE OR REPLACE FUNCTION public.protect_governed_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Trusted server-side RPCs set scrapio.allow_governed_write = 'true' transaction-locally.
  IF current_setting('scrapio.allow_governed_write', true) = 'true' THEN
    RETURN NEW;
  END IF;

  -- Allow superuser / postgres migration/maintenance outside authenticated/anon PostgREST roles
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'profiles' THEN
    IF NEW.internal_role IS DISTINCT FROM OLD.internal_role
       OR NEW.account_state IS DISTINCT FROM OLD.account_state
       OR NEW.phone_verified IS DISTINCT FROM OLD.phone_verified THEN
      RAISE EXCEPTION 'Direct modification of protected profile fields is forbidden.';
    END IF;
  ELSIF TG_TABLE_NAME = 'businesses' THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.verification_notes IS DISTINCT FROM OLD.verification_notes
       OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at THEN
      RAISE EXCEPTION 'Direct modification of verification_status is forbidden. Use governed RPCs.';
    END IF;
  ELSIF TG_TABLE_NAME = 'scrap_listings' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.reserved_quantity IS DISTINCT FROM OLD.reserved_quantity
       OR NEW.committed_quantity IS DISTINCT FROM OLD.committed_quantity
       OR NEW.remaining_quantity IS DISTINCT FROM OLD.remaining_quantity
       OR NEW.moderation_notes IS DISTINCT FROM OLD.moderation_notes THEN
      RAISE EXCEPTION 'Direct modification of listing status or reserved quantities is forbidden. Use governed RPCs.';
    END IF;
  ELSIF TG_TABLE_NAME = 'offers' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.previous_offer_id IS DISTINCT FROM OLD.previous_offer_id THEN
      RAISE EXCEPTION 'Direct modification of offers.status is forbidden. Use governed RPCs.';
    END IF;
  ELSIF TG_TABLE_NAME = 'transactions' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.confirmed_by IS DISTINCT FROM OLD.confirmed_by
       OR NEW.confirmed_at IS DISTINCT FROM OLD.confirmed_at THEN
      RAISE EXCEPTION 'Direct modification of transactions.status is forbidden. Use governed RPCs.';
    END IF;
  ELSIF TG_TABLE_NAME = 'transport_jobs' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      RAISE EXCEPTION 'Direct modification of transport_jobs.status is forbidden. Use governed RPCs.';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_protect_profiles
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.protect_governed_columns();

CREATE TRIGGER trg_protect_businesses
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.protect_governed_columns();

CREATE TRIGGER trg_protect_scrap_listings
  BEFORE UPDATE ON public.scrap_listings
  FOR EACH ROW EXECUTE FUNCTION public.protect_governed_columns();

CREATE TRIGGER trg_protect_offers
  BEFORE UPDATE ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.protect_governed_columns();

CREATE TRIGGER trg_protect_transactions
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.protect_governed_columns();

CREATE TRIGGER trg_protect_transport_jobs
  BEFORE UPDATE ON public.transport_jobs
  FOR EACH ROW EXECUTE FUNCTION public.protect_governed_columns();

-- Column-level confidentiality on deal_charges & business_invitations
REVOKE ALL ON public.deal_charges FROM anon, authenticated;
GRANT SELECT (
  id, transaction_id, charge_type, label, calculation_basis, rate_or_formula,
  quoted_amount, final_amount, payer, billing_party, tax_treatment,
  invoice_reference, status, created_at, updated_at
) ON public.deal_charges TO authenticated;

REVOKE ALL ON public.business_invitations FROM anon, authenticated;
GRANT SELECT (
  id, business_id, invited_email, member_role, status,
  expires_at, accepted_by, accepted_at, created_by, created_at
) ON public.business_invitations TO authenticated;

-- ============================================================
-- 3. Enable RLS on all 27 tables
-- ============================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_deletion_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrap_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrap_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrap_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.buyer_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transport_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weighment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_tax_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaction_tax_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eway_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deal_charges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_disclosure_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 4. RLS Policies per Table
-- ============================================================

-- 1. profiles
CREATE POLICY profiles_select_own_or_staff ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_internal_staff());

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

-- 2. businesses (never exposed directly to outside buyers/sellers pre-confirmation)
CREATE POLICY businesses_select_member_or_staff ON public.businesses
  FOR SELECT TO authenticated
  USING (public.is_business_member(id) OR public.is_internal_staff());

CREATE POLICY businesses_update_member ON public.businesses
  FOR UPDATE TO authenticated
  USING (public.is_business_member(id))
  WITH CHECK (public.is_business_member(id));

-- 3. business_members
CREATE POLICY business_members_select_own_biz_or_staff ON public.business_members
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_business_member(business_id) OR public.is_internal_staff());

-- 4. business_documents
CREATE POLICY business_documents_select_member_or_staff ON public.business_documents
  FOR SELECT TO authenticated
  USING (public.is_business_member(business_id) OR public.is_internal_staff());

CREATE POLICY business_documents_insert_member ON public.business_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_business_member(business_id)
    AND uploaded_by = auth.uid()
    AND review_state = 'pending'
  );

-- 5. business_invitations
CREATE POLICY business_invitations_select_member_or_staff ON public.business_invitations
  FOR SELECT TO authenticated
  USING (public.is_business_member(business_id) OR public.is_internal_staff());

-- 6. account_deletion_requests
CREATE POLICY deletion_requests_select_own_or_admin ON public.account_deletion_requests
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

-- 7. scrap_categories
CREATE POLICY scrap_categories_select_active_or_staff ON public.scrap_categories
  FOR SELECT TO authenticated, anon
  USING (is_active = TRUE OR public.is_internal_staff());

CREATE POLICY scrap_categories_admin_manage ON public.scrap_categories
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 8. scrap_listings (strictly broad_location only; seller identity masked via public RPC)
CREATE POLICY scrap_listings_select_scoped ON public.scrap_listings
  FOR SELECT TO authenticated
  USING (
    public.is_business_member(seller_business_id, 'seller')
    OR public.is_internal_staff()
    OR (
      status = 'approved'
      AND expires_at > now()
      AND EXISTS (
        SELECT 1
        FROM public.business_members bm
        JOIN public.businesses b ON b.id = bm.business_id
        WHERE bm.user_id = auth.uid()
          AND bm.status = 'active'
          AND bm.member_role = 'buyer'
          AND b.verification_status = 'approved'
      )
    )
  );

CREATE POLICY scrap_listings_insert_seller ON public.scrap_listings
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_business_member(seller_business_id, 'seller')
    AND created_by = auth.uid()
    AND status = 'draft'
  );

CREATE POLICY scrap_listings_update_seller_editable ON public.scrap_listings
  FOR UPDATE TO authenticated
  USING (
    public.is_business_member(seller_business_id, 'seller')
    AND status IN ('draft', 'changes_requested')
  )
  WITH CHECK (
    public.is_business_member(seller_business_id, 'seller')
  );

-- 9. scrap_media
CREATE POLICY scrap_media_select_scoped ON public.scrap_media
  FOR SELECT TO authenticated
  USING (
    public.is_listing_seller(listing_id)
    OR public.is_internal_staff()
    OR EXISTS (
      SELECT 1 FROM public.scrap_listings sl
      WHERE sl.id = listing_id AND sl.status = 'approved' AND sl.expires_at > now()
    )
  );

CREATE POLICY scrap_media_insert_seller ON public.scrap_media
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_listing_seller(listing_id)
    AND uploaded_by = auth.uid()
  );

-- 10. buyer_requirements
CREATE POLICY buyer_requirements_select_own_or_staff ON public.buyer_requirements
  FOR SELECT TO authenticated
  USING (public.is_business_member(buyer_business_id, 'buyer') OR public.is_internal_staff());

CREATE POLICY buyer_requirements_insert_buyer ON public.buyer_requirements
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_business_member(buyer_business_id, 'buyer')
    AND created_by = auth.uid()
  );

CREATE POLICY buyer_requirements_update_buyer ON public.buyer_requirements
  FOR UPDATE TO authenticated
  USING (public.is_business_member(buyer_business_id, 'buyer'))
  WITH CHECK (public.is_business_member(buyer_business_id, 'buyer'));

-- 11. offers (private: only submitting buyer, listing seller, and staff)
CREATE POLICY offers_select_scoped ON public.offers
  FOR SELECT TO authenticated
  USING (
    public.is_business_member(buyer_business_id, 'buyer')
    OR public.is_listing_seller(listing_id)
    OR public.is_internal_staff()
  );

-- 12. offer_revisions
CREATE POLICY offer_revisions_select_scoped ON public.offer_revisions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offers o
      WHERE o.id = offer_id
        AND (
          public.is_business_member(o.buyer_business_id, 'buyer')
          OR public.is_listing_seller(o.listing_id)
          OR public.is_internal_staff()
        )
    )
  );

-- 13. transactions
CREATE POLICY transactions_select_party_or_staff ON public.transactions
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(id) OR public.is_internal_staff());

-- 14. transport_jobs
CREATE POLICY transport_jobs_select_party_or_staff ON public.transport_jobs
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(transaction_id) OR public.is_internal_staff());

-- 15. weighment_records
CREATE POLICY weighment_records_select_party_or_staff ON public.weighment_records
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(transaction_id) OR public.is_internal_staff());

-- 16. delivery_confirmations
CREATE POLICY delivery_confirmations_select_party_or_staff ON public.delivery_confirmations
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(transaction_id) OR public.is_internal_staff());

-- 17. transaction_status_history
CREATE POLICY status_history_select_scoped ON public.transaction_status_history
  FOR SELECT TO authenticated
  USING (
    public.is_internal_staff()
    OR (entity_type = 'listing' AND public.is_listing_seller(entity_id))
    OR (entity_type = 'transaction' AND public.is_transaction_party(entity_id))
    OR (entity_type = 'verification' AND public.is_business_member(entity_id))
    OR (
      entity_type = 'offer'
      AND EXISTS (
        SELECT 1 FROM public.offers o
        WHERE o.id = entity_id
          AND (public.is_business_member(o.buyer_business_id) OR public.is_listing_seller(o.listing_id))
      )
    )
    OR (
      entity_type = 'transport'
      AND EXISTS (
        SELECT 1 FROM public.transport_jobs tj
        WHERE tj.id = entity_id AND public.is_transaction_party(tj.transaction_id)
      )
    )
  );

-- 18. business_tax_profiles
CREATE POLICY tax_profiles_select_member_or_staff ON public.business_tax_profiles
  FOR SELECT TO authenticated
  USING (public.is_business_member(business_id) OR public.is_internal_staff());

-- 19. transaction_tax_lines
CREATE POLICY txn_tax_lines_select_party_or_staff ON public.transaction_tax_lines
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(transaction_id) OR public.is_internal_staff());

-- 20. invoices
CREATE POLICY invoices_select_party_or_staff ON public.invoices
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(transaction_id) OR public.is_internal_staff());

-- 21. eway_bills
CREATE POLICY eway_bills_select_party_or_staff ON public.eway_bills
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(transaction_id) OR public.is_internal_staff());

-- 22. deal_charges
CREATE POLICY deal_charges_select_party_or_staff ON public.deal_charges
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(transaction_id) OR public.is_internal_staff());

-- 23. settlements
CREATE POLICY settlements_select_party_or_staff ON public.settlements
  FOR SELECT TO authenticated
  USING (public.is_transaction_party(transaction_id) OR public.is_internal_staff());

-- 24. contact_disclosure_logs
CREATE POLICY contact_disclosure_select_scoped ON public.contact_disclosure_logs
  FOR SELECT TO authenticated
  USING (
    recipient_user_id = auth.uid()
    OR public.is_transaction_party(transaction_id)
    OR public.is_internal_staff()
  );

-- 25. notifications
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY notifications_update_own_read ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- 26. support_cases
CREATE POLICY support_cases_select_scoped ON public.support_cases
  FOR SELECT TO authenticated
  USING (
    raised_by_user_id = auth.uid()
    OR (transaction_id IS NOT NULL AND public.is_transaction_party(transaction_id))
    OR public.is_internal_staff()
  );

CREATE POLICY support_cases_insert_member ON public.support_cases
  FOR INSERT TO authenticated
  WITH CHECK (
    raised_by_user_id = auth.uid()
    AND (raised_by_business_id IS NULL OR public.is_business_member(raised_by_business_id))
  );

-- 27. audit_logs (strictly internal staff read-only)
CREATE POLICY audit_logs_select_staff_only ON public.audit_logs
  FOR SELECT TO authenticated
  USING (public.is_internal_staff());
