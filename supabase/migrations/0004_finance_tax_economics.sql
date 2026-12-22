-- 0004_finance_tax_economics.sql
-- Versioned business tax profiles, transaction tax lines, invoices, e-way bills, deal charges, settlements (6 tables)
-- Safeguard: no hardcoded GST/HSN/TDS/TCS or commission rates; deal_charges default to inactive_config.

-- 18. business_tax_profiles
CREATE TABLE public.business_tax_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL UNIQUE REFERENCES public.businesses(id) ON DELETE CASCADE,
  legal_name TEXT NOT NULL,
  billing_address TEXT NOT NULL,
  gstin TEXT CHECK (
    gstin IS NULL OR gstin = '' OR gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$'
  ),
  review_state TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    review_state IN ('pending_review', 'reviewed', 'needs_update')
  ),
  version INT NOT NULL DEFAULT 1 CHECK (version >= 1),
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_business_tax_profiles_updated_at
  BEFORE UPDATE ON public.business_tax_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 19. transaction_tax_lines
CREATE TABLE public.transaction_tax_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  material_description TEXT NOT NULL,
  hsn_code TEXT,
  quantity NUMERIC(14, 3) NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL CHECK (unit IN ('MT', 'kg', 'lot')),
  taxable_value NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (taxable_value >= 0),
  cgst_rate NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (cgst_rate >= 0),
  cgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (cgst_amount >= 0),
  sgst_rate NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (sgst_rate >= 0),
  sgst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (sgst_amount >= 0),
  igst_rate NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (igst_rate >= 0),
  igst_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (igst_amount >= 0),
  tds_tcs_type TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    tds_tcs_type IN ('none', 'tds', 'tcs', 'pending_review')
  ),
  tds_tcs_rate NUMERIC(6, 3) NOT NULL DEFAULT 0 CHECK (tds_tcs_rate >= 0),
  tds_tcs_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (tds_tcs_amount >= 0),
  tax_treatment_state TEXT NOT NULL DEFAULT 'pending_review' CHECK (
    tax_treatment_state IN ('pending_review', 'configured')
  ),
  updated_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_txn_tax_lines_txn ON public.transaction_tax_lines(transaction_id);

CREATE TRIGGER trg_txn_tax_lines_updated_at
  BEFORE UPDATE ON public.transaction_tax_lines
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 20. invoices
CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL,
  invoice_date DATE NOT NULL,
  invoice_type TEXT NOT NULL CHECK (
    invoice_type IN ('seller_tax_invoice', 'scrapio_service_invoice', 'credit_note', 'debit_note')
  ),
  issuer_party TEXT NOT NULL,
  recipient_party TEXT NOT NULL,
  taxable_value NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (taxable_value >= 0),
  tax_total NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (tax_total >= 0),
  grand_total NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (grand_total >= 0),
  file_storage_path TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (transaction_id, invoice_number)
);

CREATE INDEX idx_invoices_txn ON public.invoices(transaction_id);

-- 21. eway_bills
CREATE TABLE public.eway_bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  eway_bill_number TEXT NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  valid_until TIMESTAMPTZ,
  transporter_details TEXT NOT NULL DEFAULT '',
  vehicle_number TEXT NOT NULL DEFAULT '',
  file_storage_path TEXT,
  created_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (transaction_id, eway_bill_number)
);

CREATE INDEX idx_eway_bills_txn ON public.eway_bills(transaction_id);

-- 22. deal_charges
-- internal_partner_cost is strictly restricted to admin/operations; never select it for seller/buyer!
CREATE TABLE public.deal_charges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  charge_type TEXT NOT NULL CHECK (charge_type IN ('commission', 'transport', 'adjustment')),
  label TEXT NOT NULL,
  calculation_basis TEXT NOT NULL DEFAULT 'Configurable rule (inactive until owner policy confirmation)',
  rate_or_formula TEXT NOT NULL DEFAULT 'unconfigured',
  quoted_amount NUMERIC(14, 2),
  final_amount NUMERIC(14, 2),
  payer TEXT NOT NULL DEFAULT 'pending_policy' CHECK (payer IN ('seller', 'buyer', 'pending_policy')),
  billing_party TEXT NOT NULL DEFAULT 'pending_policy',
  internal_partner_cost NUMERIC(14, 2),
  tax_treatment TEXT NOT NULL DEFAULT 'pending_review',
  invoice_reference TEXT,
  status TEXT NOT NULL DEFAULT 'inactive_config' CHECK (
    status IN ('inactive_config', 'pending', 'invoiced', 'collected')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_deal_charges_txn ON public.deal_charges(transaction_id);

CREATE TRIGGER trg_deal_charges_updated_at
  BEFORE UPDATE ON public.deal_charges
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 23. settlements
CREATE TABLE public.settlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  amount_due NUMERIC(14, 2) NOT NULL CHECK (amount_due >= 0),
  payment_reference TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'partial', 'settled')),
  settled_at TIMESTAMPTZ,
  recorded_by UUID NOT NULL REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_settlements_txn ON public.settlements(transaction_id);

CREATE TRIGGER trg_settlements_updated_at
  BEFORE UPDATE ON public.settlements
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
