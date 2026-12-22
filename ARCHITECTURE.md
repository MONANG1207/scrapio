# SCRAPIO — Architecture

## Frontend Structure (React Native + Expo Router)
- `src/app/_layout.tsx`: Root providers (`SafeAreaProvider`, `I18nextProvider`, `AuthProvider`, navigation theme) and splash screen lifecycle.
- `src/app/index.tsx` & `src/app/(public)/`: Public landing, How SCRAPIO Works, About & Contact, Terms & Privacy.
- `src/app/(auth)/`: Email/password sign-in, business registration, and password reset.
- `src/app/(app)/`: Authenticated workspace gate redirecting unauthenticated users to `/(auth)/login`.
  - `(seller)/`: Seller Dashboard, Listings (list/create/detail+offers), Transactions & Transport, Account Hub.
  - `(buyer)/`: Buyer Dashboard, Discover Lots (masked seller identity), Lot Detail & Offer Submission, Purchasing Requirements, Offers & Purchases, Account Hub.
  - `(admin)/`: SCRAPIO Operations Overview, Business Verification Queue, Listing Moderation & Categories, Deals/Tax/Earnings, SCRAPIO-Coordinated Transport Jobs.
  - Shared routes: `business-profile`, `verification`, `tax-profile`, `team`, `notifications`, `settings`.

## Backend Architecture (Planned Phase 2)
- **Database**: Supabase PostgreSQL with versioned migrations (`supabase/migrations/`).
- **Server-side logic**: PostgreSQL transactional RPCs + Supabase Edge Functions for governed state transitions (`allowed_from -> allowed_to`), atomic partial-quantity reservation, expiry enforcement, and audit logging.
- **Storage**: Private Supabase Storage buckets (`business-documents`, `invoices-tax-docs`, `weighment-proofs`) accessed via short-lived signed URLs; public/authorized listing media bucket for approved listings.

## Authentication & Role Model
- Supabase Auth (email/password + email reset; SMS OTP excluded from MVP to avoid paid SMS costs and insecure fakes).
- Roles (`seller`, `buyer`, `admin`, `operations`) stored and enforced server-side. Business verification status (`not_submitted` -> `under_review` -> `approved` / `rejected` / `more_information_required` / `suspended`) is tracked separately from login.

## External Integrations
- **Maps (MVP)**: OpenStreetMap + Leaflet for authorized pickup/destination display (Phase 7).
- **Email**: Supabase Auth email initially; replaceable email adapter later if needed.
