# SCRAPIO — Project Status

## Completed
- **Phase 0 (Inspect & Plan)**: Inspected workspace, verified free-tier limits, archived legacy Capacitor/Vite files safely into `_legacy_capacitor/`.
- **Phase 1 (Project Foundation & Frontend App Shell — Android + iOS)**: Expo SDK 58 + React Native + TypeScript + Expo Router + theme + i18n (`en`/`hi`/`gu`) + Zod + state machine + Jest tests.
- **Phase 2 (Supabase Foundation)**: `supabase/config.toml`, versioned migrations `0001`–`0009` (27 tables, RLS enabled on all 27 tables, column-level security on `deal_charges.internal_partner_cost` & `business_invitations.token_hash`, governed-column update protection triggers, central `transition_entity_status` RPC, atomic `SELECT ... FOR UPDATE` partial-quantity reservation, server-side expiry checks, masked public discovery RPC, staged contact disclosure + `contact_disclosure_logs`, 4 private storage buckets, dev-only `seed.sql`), and passing PostgreSQL RLS/E2E test suite (`tests/supabase_rls.mjs`).
- **Phase 3 (Auth & Business Onboarding)**: Wired `AuthContext.tsx`, `LanguagePicker`, `business-profile.tsx`, `verification.tsx` (private `business-documents` upload), `tax-profile.tsx`, `team.tsx` (single-use time-limited invitations + retention-aware deletion requests), and `(admin)/verifications.tsx`.
- **Phase 4 (Seller Listing Workflow)**: Wired `scrap_categories`, `scrap_listings`, `scrap_media` private uploads, seller listing CRUD/detail/offer controls, and `(admin)/listings-review.tsx` moderation RPCs.
- **Phase 5 (Buyer Workflow & Offer Negotiation)**: Wired `(buyer)/discover.tsx` (masked seller identity), `buyer_requirements`, private `offers` + immutable counter-offer trail, server-enforced expiry, atomic partial-quantity reservation, and `(buyer)/offers.tsx`.
- **Phase 6 (Transactions, Tax, Invoices & Deal Economics)**: Wired admin transaction confirmation, staged contact disclosure (`get_disclosed_counterparty_contact`), `transaction_tax_lines`, `invoices`, `eway_bills`, `deal_charges` (admin-only `internal_partner_cost`), and `settlements`.
- **Phase 7 (SCRAPIO Transport Operations)**: Wired `(admin)/transport.tsx` (`weighment_records`, `delivery_confirmations`, private `weighment-proofs` uploads, transport state transitions), `OsmLocationPreview` (free OpenStreetMap coordinates without live GPS claims), and seller/buyer read-only tracking views.
- **Phase 8 (Notifications)**: Wired `notifications.tsx` (`listNotifications`, `markNotificationRead`, `markAllNotificationsRead`) and optional non-blocking `supabase/functions/notify-email/index.ts`.
- **Phase 9 (QA & Pilot Readiness)**: Verified end-to-end Seller → Admin → Buyer → Admin/Ops workflow, cross-tenant RLS isolation, private storage RLS, invalid transitions, expired offers, partial quantities, retention-aware deletion, English/Hindi/Gujarati key parity, zero secret exposure in `src/`, `typecheck`, `expo lint`, Jest suites, and PostgreSQL RLS/E2E tests; documented setup, deployment, and backup procedures in `README.md`.

## Deployment Prerequisites (Pilot Launch)
- Provide real `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` in `.env` and run `npx supabase db push` against your Supabase project.
- Configure custom SMTP/Resend secrets in Supabase Edge Functions if email alerts are desired.
- Complete human review of Hindi/Gujarati legal & tax copy and run on physical Android/iOS devices via Expo Go or EAS Build.
