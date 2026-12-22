-- 0003_transactions_transport.sql
-- Confirmed B2B transactions, SCRAPIO-coordinated transport, weighment, delivery, and status history (5 tables)

-- 13. transactions
CREATE TABLE public.transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  listing_id UUID NOT NULL REFERENCES public.scrap_listings(id),
  offer_id UUID NOT NULL UNIQUE REFERENCES public.offers(id),
  seller_business_id UUID NOT NULL REFERENCES public.businesses(id),
  buyer_business_id UUID NOT NULL REFERENCES public.businesses(id),
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL CHECK (unit IN ('MT', 'kg', 'lot')),
  agreed_rate_per_unit NUMERIC(14, 2) NOT NULL CHECK (agreed_rate_per_unit > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  status TEXT NOT NULL DEFAULT 'pending_confirmation' CHECK (
    status IN (
      'pending_confirmation',
      'confirmed',
      'transport_planning',
      'pickup_scheduled',
      'picked_up',
      'in_transit',
      'delivered',
      'verification_pending',
      'settlement_pending',
      'completed',
      'cancelled',
      'disputed'
    )
  ),
  confirmed_by UUID REFERENCES public.profiles(id),
  confirmed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_transactions_seller ON public.transactions(seller_business_id, status);
CREATE INDEX idx_transactions_buyer ON public.transactions(buyer_business_id, status);

CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 14. transport_jobs (SCRAPIO-managed internal transport coordination only)
CREATE TABLE public.transport_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL UNIQUE REFERENCES public.transactions(id) ON DELETE CASCADE,
  planned_pickup_window TEXT NOT NULL DEFAULT 'Pending operations scheduling',
  pickup_address_snapshot TEXT NOT NULL DEFAULT '',
  delivery_address_snapshot TEXT NOT NULL DEFAULT '',
  pickup_lat DOUBLE PRECISION,
  pickup_lng DOUBLE PRECISION,
  delivery_lat DOUBLE PRECISION,
  delivery_lng DOUBLE PRECISION,
  internal_vehicle_arrangement TEXT NOT NULL DEFAULT '',
  delay_or_exception_notes TEXT,
  status TEXT NOT NULL DEFAULT 'planning' CHECK (
    status IN (
      'planning',
      'scheduled',
      'pickup_in_progress',
      'picked_up',
      'in_transit',
      'delivered',
      'delayed',
      'cancelled'
    )
  ),
  assigned_ops_user_id UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_transport_jobs_status ON public.transport_jobs(status);

CREATE TRIGGER trg_transport_jobs_updated_at
  BEFORE UPDATE ON public.transport_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 15. weighment_records
CREATE TABLE public.weighment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  transport_job_id UUID REFERENCES public.transport_jobs(id) ON DELETE SET NULL,
  gross_weight NUMERIC(14, 3) CHECK (gross_weight IS NULL OR gross_weight > 0),
  tare_weight NUMERIC(14, 3) CHECK (tare_weight IS NULL OR tare_weight >= 0),
  net_weight NUMERIC(14, 3) NOT NULL CHECK (net_weight > 0),
  unit TEXT NOT NULL CHECK (unit IN ('MT', 'kg', 'lot')),
  source_type TEXT NOT NULL CHECK (
    source_type IN ('loading_weighbridge', 'unloading_weighbridge', 'third_party_weighbridge')
  ),
  measured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  evidence_storage_path TEXT,
  notes TEXT,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_weighment_records_txn ON public.weighment_records(transaction_id, measured_at DESC);

-- 16. delivery_confirmations
CREATE TABLE public.delivery_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL UNIQUE REFERENCES public.transactions(id) ON DELETE CASCADE,
  transport_job_id UUID REFERENCES public.transport_jobs(id) ON DELETE SET NULL,
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  receiver_name TEXT NOT NULL,
  condition_notes TEXT,
  evidence_storage_path TEXT,
  confirmed_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 17. transaction_status_history (immutable audit trail of status transitions)
CREATE TABLE public.transaction_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (
    entity_type IN ('listing', 'offer', 'transaction', 'transport', 'verification')
  ),
  entity_id UUID NOT NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor_user_id UUID REFERENCES public.profiles(id),
  actor_role TEXT NOT NULL,
  reason TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_status_history_entity ON public.transaction_status_history(entity_type, entity_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.prevent_immutable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is immutable and cannot be updated or deleted.', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER trg_status_history_immutable
  BEFORE UPDATE OR DELETE ON public.transaction_status_history
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();
