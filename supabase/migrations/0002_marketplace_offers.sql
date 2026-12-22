-- 0002_marketplace_offers.sql
-- Multi-category industrial scrap marketplace, media, requirements, and offers (6 tables)

-- 7. scrap_categories
CREATE TABLE public.scrap_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_scrap_categories_updated_at
  BEFORE UPDATE ON public.scrap_categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 8. scrap_listings
CREATE TABLE public.scrap_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_business_id UUID NOT NULL REFERENCES public.businesses(id),
  category_id UUID NOT NULL REFERENCES public.scrap_categories(id),
  title TEXT NOT NULL CHECK (char_length(trim(title)) >= 5),
  description TEXT NOT NULL CHECK (char_length(trim(description)) >= 10),
  grade_or_condition TEXT NOT NULL CHECK (char_length(trim(grade_or_condition)) >= 2),
  original_quantity NUMERIC(14, 3) NOT NULL CHECK (original_quantity > 0),
  reserved_quantity NUMERIC(14, 3) NOT NULL DEFAULT 0 CHECK (reserved_quantity >= 0),
  committed_quantity NUMERIC(14, 3) NOT NULL DEFAULT 0 CHECK (committed_quantity >= 0),
  remaining_quantity NUMERIC(14, 3) NOT NULL CHECK (remaining_quantity >= 0),
  unit TEXT NOT NULL CHECK (unit IN ('MT', 'kg', 'lot')),
  broad_location TEXT NOT NULL,
  availability_window TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN (
      'draft',
      'submitted',
      'under_review',
      'approved',
      'changes_requested',
      'rejected',
      'matched',
      'closed'
    )
  ),
  moderation_notes TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_listing_quantity_balance CHECK (
    reserved_quantity + committed_quantity + remaining_quantity = original_quantity
  )
);

CREATE INDEX idx_scrap_listings_seller ON public.scrap_listings(seller_business_id, status);
CREATE INDEX idx_scrap_listings_discover ON public.scrap_listings(status, category_id, expires_at);

CREATE TRIGGER trg_scrap_listings_updated_at
  BEFORE UPDATE ON public.scrap_listings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 9. scrap_media
CREATE TABLE public.scrap_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.scrap_listings(id) ON DELETE CASCADE,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'application/pdf')),
  file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 10485760),
  sort_order INT NOT NULL DEFAULT 0,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_scrap_media_listing ON public.scrap_media(listing_id, sort_order);

-- 10. buyer_requirements
CREATE TABLE public.buyer_requirements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  buyer_business_id UUID NOT NULL REFERENCES public.businesses(id),
  category_id UUID REFERENCES public.scrap_categories(id),
  material_notes TEXT NOT NULL,
  estimated_quantity TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'MT' CHECK (unit IN ('MT', 'kg', 'lot')),
  preferred_regions TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'fulfilled', 'archived')),
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_buyer_requirements_biz ON public.buyer_requirements(buyer_business_id, status);

CREATE TRIGGER trg_buyer_requirements_updated_at
  BEFORE UPDATE ON public.buyer_requirements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 11. offers (private negotiation with immutable counter-offer self-FK)
CREATE TABLE public.offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES public.scrap_listings(id) ON DELETE CASCADE,
  buyer_business_id UUID NOT NULL REFERENCES public.businesses(id),
  offered_quantity NUMERIC(14, 3) NOT NULL CHECK (offered_quantity > 0),
  unit TEXT NOT NULL CHECK (unit IN ('MT', 'kg', 'lot')),
  price_basis TEXT NOT NULL,
  offered_price_per_unit NUMERIC(14, 2) NOT NULL CHECK (offered_price_per_unit > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  terms TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_by_role TEXT NOT NULL CHECK (created_by_role IN ('buyer', 'seller')),
  created_by_user_id UUID NOT NULL REFERENCES public.profiles(id),
  previous_offer_id UUID REFERENCES public.offers(id),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN ('submitted', 'under_review', 'accepted', 'rejected', 'countered', 'withdrawn', 'expired')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_offers_listing ON public.offers(listing_id, status);
CREATE INDEX idx_offers_buyer ON public.offers(buyer_business_id, status);
CREATE INDEX idx_offers_expiry ON public.offers(status, expires_at);

CREATE TRIGGER trg_offers_updated_at
  BEFORE UPDATE ON public.offers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 12. offer_revisions (immutable snapshot history)
CREATE TABLE public.offer_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  offer_id UUID NOT NULL REFERENCES public.offers(id) ON DELETE CASCADE,
  revision_number INT NOT NULL CHECK (revision_number >= 1),
  offered_quantity NUMERIC(14, 3) NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('MT', 'kg', 'lot')),
  price_basis TEXT NOT NULL,
  offered_price_per_unit NUMERIC(14, 2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  terms TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_by_role TEXT NOT NULL CHECK (created_by_role IN ('buyer', 'seller', 'admin')),
  created_by_user_id UUID NOT NULL REFERENCES public.profiles(id),
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (offer_id, revision_number)
);
