# SCRAPIO Mobile App (Android & iOS) & Supabase Backend

**Tagline:** Factory se Recycler, Seedha.

SCRAPIO is a **B2B industrial scrap marketplace and managed transportation service** connecting factories and manufacturing units with verified industrial buyers, recyclers, and processors.

## Key Product & Security Rules
- **B2B Only**: No household or doorstep kabadi collection.
- **Multi-category**: Supports ferrous, non-ferrous, plastics, industrial electrical/equipment, and recoverable industrial packaging (admin-managed categories).
- **SCRAPIO-Managed Transportation**: SCRAPIO coordinates transport internally (`transport_jobs`, `weighment_records`, `delivery_confirmations`); no public tempo-driver marketplace.
- **Server-Enforced Security**: All 27 tables use PostgreSQL RLS; client status writes are blocked; transitions run through governed RPCs (`transition_entity_status`), partial quantities use `SELECT ... FOR UPDATE`, `deal_charges.internal_partner_cost` is hidden from non-staff, and private buckets use short-lived signed URLs.

## Local Setup & Verification

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set your Supabase project URL and **anon** key (never put `SUPABASE_SERVICE_ROLE_KEY` in `EXPO_PUBLIC_*`):
   ```bash
   cp .env.example .env
   ```
3. Run quality, UI, and PostgreSQL RLS/transition tests:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   ```
   (`npm test` runs both Jest mobile suites and `tests/supabase_rls.mjs` against an in-process PostgreSQL engine via PGlite.)

## Supabase Deployment & Operations

1. Link and push migrations (`supabase/migrations/0001`–`0009`):
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```
2. Seed dev categories (optional in development only):
   ```bash
   psql "$SUPABASE_DB_URL" -f supabase/seed.sql
   ```
3. Optional non-blocking email notification relay (`supabase/functions/notify-email`):
   ```bash
   npx supabase functions deploy notify-email
   npx supabase secrets set RESEND_API_KEY=<optional-key> SCRAPIO_FROM_EMAIL=alerts@scrapio.in
   ```
4. Database Backups & Restore (Pilot Operations):
   - Enable Supabase daily automated backups or export before schema changes:
     ```bash
     npx supabase db dump --linked -f backup_schema.sql
     npx supabase db dump --linked --data-only -f backup_data.sql
     ```
   - Never hard-delete `transactions`, `invoices`, `transaction_tax_lines`, `eway_bills`, or `audit_logs`.

## Running the Mobile App

```bash
npx expo start
```
- Press `a` for Android Emulator (requires Android Studio / SDK) or scan the QR code in Expo Go.
- For cloud Android/iOS builds without local SDKs: `npx eas-cli@latest build --platform all`.

## Localization
Scaffolding for **English (`en`)**, **Hindi (`hi`)**, and **Gujarati (`gu`)** is located in `src/lib/i18n/locales/`. Tax, legal, and financial translations require professional human review before production launch.
