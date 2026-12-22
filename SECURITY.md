# SCRAPIO — Security Model

## Core Principles
1. **No client-side trust**: UI role guards (`src/lib/permissions/guards.ts`) only control presentation. All authorization, verification gates, status transitions, and contact disclosures are enforced by PostgreSQL RLS and server-side RPCs (Phase 2).
2. **No secrets in mobile bundle**: Only `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are exposed to the client. `SUPABASE_SERVICE_ROLE_KEY` must stay exclusively in server/Edge Function secrets.
3. **Secure token storage**: Auth sessions are stored via `expo-secure-store` (Android Keystore / iOS Keychain) via `src/lib/supabase/client.ts`.
4. **Staged contact disclosure**: Pre-confirmation queries hide phone numbers, emails, and exact facility addresses. Post-confirmation and admin break-glass access will log to `contact_disclosure_logs`.
5. **Document & file safety**: Verification files validate MIME type (`application/pdf`, `image/jpeg`, `image/png`) and max size (10 MB) on-device and must be re-validated server-side with private storage bucket RLS and time-limited signed URLs.
6. **Governed status transitions**: Clients cannot write status columns directly; all transitions validate actor role, current/target states, expiry timestamps, and write to `transaction_status_history` and `audit_logs`.
7. **Tax & fee safeguards**: Fee/commission rules remain configurable and inactive by default. Tax profiles and line items are versioned/audited and require qualified tax review before production use.

## Known Current Security Limitations (Phase 1)
- Phase 1 delivers the mobile frontend shell and client validation only; server-side RLS policies, storage buckets, and transition RPCs are scheduled for Phase 2.
- `__DEV__` preview mode allows local inspection of role screens using sample fixtures and is disabled in production builds (`!__DEV__`).
