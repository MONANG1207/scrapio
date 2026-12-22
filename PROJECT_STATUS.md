# SCRAPIO — Project Status

## Completed
- **Phase 0 (Inspect & Plan)**: Inspected workspace, verified free-tier limits, archived legacy Capacitor/Vite files safely into `_legacy_capacitor/` (preserving `stitch_scrapio_web_app_ui (3)/`).
- **Phase 1 (Project Foundation & Frontend App Shell — Android + iOS)**:
  - Initialized React Native + Expo (SDK 58) + TypeScript + Expo Router.
  - Built shared design tokens (`src/constants/theme.ts`) and accessible mobile UI primitives (`src/components/ui/`).
  - Configured i18n scaffolding for English, Hindi, and Gujarati (`src/lib/i18n/`).
  - Configured Supabase client with `expo-secure-store` adapter (`src/lib/supabase/client.ts`) and safe unconfigured-state handling.
  - Built client-side status transition governance (`src/lib/transitions/stateMachine.ts`), role guards (`src/lib/permissions/guards.ts`), and Zod schemas (`src/lib/validation/schemas.ts`).
  - Built native screens for Public Landing/Info, Auth (Login/Register/Forgot Password), Shared Compliance/Account (Business Profile, Verification Docs, Tax/GST Profile, Team Invitations & Account Deletion, Notifications, Settings), Seller Workspace, Buyer Workspace, and SCRAPIO Admin/Operations Workspace.
  - Added Jest unit/component test suites (`tests/`).

## In Progress
- **Phase 2 (Supabase Foundation)**: Awaiting Supabase project creation/credentials and owner confirmation on open business policy defaults before applying SQL migrations and RLS policies.

## Remaining
- Phase 2: PostgreSQL migrations, RLS policies, private storage buckets, transition RPCs, dev seed data.
- Phase 3–8: Connect live Supabase auth, business onboarding, listings, offers, transactions/tax/invoices, SCRAPIO transport operations, and notifications.
- Phase 9: Real-device Android & iOS testing, RLS penetration tests, human translation review, pilot readiness.

## Known Bugs / Limitations
- Backend persistence is not wired yet (`EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` unset); mutations show explicit backend-unconfigured errors rather than faking success.
- `__DEV__` preview mode uses clearly labeled development sample fixtures (`src/lib/dev/sampleData.ts`).

## Current Setup Blockers
- Supabase project URL & anon key needed in `.env` for Phase 2 connection.
- Android SDK (`adb`) / iOS macOS or EAS credentials needed for device/emulator binary testing.

## Next Recommended Task
- Run Phase 2: create `supabase/migrations/` (tables, RLS, transition matrix RPCs, private storage buckets) and link a Supabase project.
