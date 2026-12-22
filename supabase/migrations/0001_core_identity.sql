-- 0001_core_identity.sql
-- Identity, business onboarding, and account governance tables (6 tables)

-- Shared updated_at helper
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- 1. profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  contact_phone TEXT,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  internal_role TEXT CHECK (internal_role IS NULL OR internal_role IN ('admin', 'operations')),
  preferred_locale TEXT NOT NULL DEFAULT 'en' CHECK (preferred_locale IN ('en', 'hi', 'gu')),
  account_state TEXT NOT NULL DEFAULT 'active' CHECK (account_state IN ('active', 'pending_deletion', 'anonymized', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 2. businesses
CREATE TABLE public.businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name TEXT NOT NULL,
  legal_name TEXT NOT NULL,
  business_type TEXT NOT NULL CHECK (
    business_type IN ('factory', 'manufacturer', 'recycler', 'processor', 'industrial_buyer')
  ),
  city TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT '',
  region_label TEXT NOT NULL DEFAULT '',
  exact_address TEXT NOT NULL DEFAULT '',
  primary_contact_phone TEXT NOT NULL DEFAULT '',
  primary_contact_email TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'not_submitted' CHECK (
    verification_status IN (
      'not_submitted',
      'under_review',
      'approved',
      'rejected',
      'more_information_required',
      'suspended'
    )
  ),
  verification_notes TEXT,
  verified_by UUID REFERENCES public.profiles(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_businesses_verification_status ON public.businesses(verification_status);

CREATE TRIGGER trg_businesses_updated_at
  BEFORE UPDATE ON public.businesses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 3. business_members
CREATE TABLE public.business_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL CHECK (member_role IN ('seller', 'buyer')),
  is_owner BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'invited', 'removed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, user_id)
);

CREATE INDEX idx_business_members_user ON public.business_members(user_id, status);
CREATE INDEX idx_business_members_biz ON public.business_members(business_id, status);

CREATE TRIGGER trg_business_members_updated_at
  BEFORE UPDATE ON public.business_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4. business_documents
CREATE TABLE public.business_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/png')),
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  review_state TEXT NOT NULL DEFAULT 'pending' CHECK (
    review_state IN ('pending', 'approved', 'rejected', 'needs_update')
  ),
  reviewer_notes TEXT,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id),
  reviewed_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_business_documents_biz ON public.business_documents(business_id, review_state);

CREATE TRIGGER trg_business_documents_updated_at
  BEFORE UPDATE ON public.business_documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 5. business_invitations (time-limited & single-use)
CREATE TABLE public.business_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  invited_email TEXT NOT NULL,
  member_role TEXT NOT NULL CHECK (member_role IN ('seller', 'buyer')),
  token_hash TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at TIMESTAMPTZ NOT NULL,
  accepted_by UUID REFERENCES public.profiles(id),
  accepted_at TIMESTAMPTZ,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_business_invitations_biz ON public.business_invitations(business_id, status);
CREATE INDEX idx_business_invitations_email ON public.business_invitations(lower(invited_email), status);

-- 6. account_deletion_requests (retention-aware; never hard-deletes financial/audit rows)
CREATE TABLE public.account_deletion_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  business_id UUID REFERENCES public.businesses(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (
    status IN ('requested', 'under_review', 'anonymized', 'rejected')
  ),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_by UUID REFERENCES public.profiles(id),
  reviewed_at TIMESTAMPTZ,
  retention_note TEXT NOT NULL DEFAULT 'Statutory transaction, invoice, tax, and audit records retained.'
);

CREATE INDEX idx_account_deletion_user ON public.account_deletion_requests(user_id, status);

-- Trigger: auto-provision profile + initial unverified business on auth.users signup.
-- SECURITY: Never trusts internal_role or verification_status from client metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_full_name TEXT;
  v_pending_biz TEXT;
  v_requested_role TEXT;
  v_biz_type TEXT;
  v_biz_id UUID;
BEGIN
  v_full_name := COALESCE(NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''), split_part(COALESCE(NEW.email, ''), '@', 1));
  v_pending_biz := NULLIF(trim(NEW.raw_user_meta_data ->> 'pending_business_name'), '');
  v_requested_role := NEW.raw_user_meta_data ->> 'requested_role';

  INSERT INTO public.profiles (id, full_name, email, internal_role, preferred_locale, account_state)
  VALUES (
    NEW.id,
    v_full_name,
    COALESCE(NEW.email, ''),
    NULL,
    'en',
    'active'
  )
  ON CONFLICT (id) DO UPDATE
    SET email = EXCLUDED.email;

  IF v_pending_biz IS NOT NULL AND v_requested_role IN ('seller', 'buyer') THEN
    v_biz_type := CASE WHEN v_requested_role = 'seller' THEN 'factory' ELSE 'recycler' END;

    INSERT INTO public.businesses (
      display_name,
      legal_name,
      business_type,
      primary_contact_email,
      verification_status
    )
    VALUES (
      v_pending_biz,
      v_pending_biz,
      v_biz_type,
      COALESCE(NEW.email, ''),
      'not_submitted'
    )
    RETURNING id INTO v_biz_id;

    INSERT INTO public.business_members (business_id, user_id, member_role, is_owner, status)
    VALUES (v_biz_id, NEW.id, v_requested_role, TRUE, 'active');
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
