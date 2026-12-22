-- 0008_storage_buckets.sql
-- Private Supabase Storage buckets with strict MIME/size limits (10 MB) and RLS policies.
-- Access uses short-lived signed URLs after membership/staff authorization.

CREATE OR REPLACE FUNCTION public.safe_uuid(p_text TEXT)
RETURNS UUID
LANGUAGE plpgsql
IMMUTABLE
AS $$
BEGIN
  IF p_text IS NULL OR p_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN NULL;
  END IF;
  RETURN p_text::uuid;
END;
$$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  (
    'business-documents',
    'business-documents',
    FALSE,
    10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png']
  ),
  (
    'invoices-tax-docs',
    'invoices-tax-docs',
    FALSE,
    10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png']
  ),
  (
    'weighment-proofs',
    'weighment-proofs',
    FALSE,
    10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png']
  ),
  (
    'scrap-media',
    'scrap-media',
    FALSE,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'application/pdf']
  )
ON CONFLICT (id) DO UPDATE
  SET public = FALSE,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Path convention:
--   business-documents/<business_id>/<filename>
--   invoices-tax-docs/<transaction_id>/<filename>
--   weighment-proofs/<transaction_id>/<filename>
--   scrap-media/<business_id>/<listing_id>/<filename>

CREATE POLICY storage_business_docs_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'business-documents'
    AND (
      public.is_internal_staff()
      OR public.is_business_member(public.safe_uuid((storage.foldername(name))[1]))
    )
  );

CREATE POLICY storage_business_docs_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'business-documents'
    AND public.is_business_member(public.safe_uuid((storage.foldername(name))[1]))
  );

CREATE POLICY storage_invoices_tax_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'invoices-tax-docs'
    AND (
      public.is_internal_staff()
      OR public.is_transaction_party(public.safe_uuid((storage.foldername(name))[1]))
    )
  );

CREATE POLICY storage_invoices_tax_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'invoices-tax-docs'
    AND (
      public.is_internal_staff()
      OR public.is_transaction_party(public.safe_uuid((storage.foldername(name))[1]))
    )
  );

CREATE POLICY storage_weighment_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'weighment-proofs'
    AND (
      public.is_internal_staff()
      OR public.is_transaction_party(public.safe_uuid((storage.foldername(name))[1]))
    )
  );

CREATE POLICY storage_weighment_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'weighment-proofs'
    AND public.is_internal_staff()
  );

CREATE POLICY storage_scrap_media_select ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'scrap-media'
    AND (
      public.is_internal_staff()
      OR public.is_business_member(public.safe_uuid((storage.foldername(name))[1]))
      OR EXISTS (
        SELECT 1
        FROM public.scrap_listings sl
        WHERE sl.id = public.safe_uuid((storage.foldername(name))[2])
          AND sl.status = 'approved'
          AND sl.expires_at > now()
      )
    )
  );

CREATE POLICY storage_scrap_media_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'scrap-media'
    AND public.is_business_member(public.safe_uuid((storage.foldername(name))[1]), 'seller')
  );
