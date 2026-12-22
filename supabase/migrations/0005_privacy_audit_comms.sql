-- 0005_privacy_audit_comms.sql
-- Contact disclosure audit, notifications, support cases, and immutable audit logs (4 tables)

-- 24. contact_disclosure_logs (immutable)
CREATE TABLE public.contact_disclosure_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES public.transactions(id) ON DELETE CASCADE,
  disclosed_business_id UUID NOT NULL REFERENCES public.businesses(id),
  recipient_user_id UUID NOT NULL REFERENCES public.profiles(id),
  disclosed_fields TEXT[] NOT NULL,
  reason TEXT NOT NULL,
  is_break_glass BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_contact_disclosure_txn ON public.contact_disclosure_logs(transaction_id, created_at DESC);

CREATE TRIGGER trg_contact_disclosure_immutable
  BEFORE UPDATE OR DELETE ON public.contact_disclosure_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();

-- 25. notifications
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN ('verification', 'listing', 'offer', 'transaction', 'transport', 'account')
  ),
  entity_type TEXT,
  entity_id UUID,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user ON public.notifications(user_id, is_read, created_at DESC);

-- 26. support_cases
CREATE TABLE public.support_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  raised_by_business_id UUID REFERENCES public.businesses(id),
  raised_by_user_id UUID NOT NULL REFERENCES public.profiles(id),
  case_type TEXT NOT NULL CHECK (case_type IN ('dispute', 'cancellation', 'exception')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'closed')),
  resolution_notes TEXT,
  resolved_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_support_cases_txn ON public.support_cases(transaction_id, status);

CREATE TRIGGER trg_support_cases_updated_at
  BEFORE UPDATE ON public.support_cases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 27. audit_logs (immutable)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES public.profiles(id),
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  before_state JSONB,
  after_state JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id, created_at DESC);

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_immutable_mutation();
