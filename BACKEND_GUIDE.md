# SCRAPIO Backend Implementation Guide (Phase 2+)

**Tagline:** *Factory se Recycler, Seedha.*

This guide is for the backend engineer building the **Supabase (PostgreSQL + Auth + RLS + Storage + Edge Functions)** backend that connects to this React Native + Expo mobile frontend.

---

## 1. Non-Negotiable Product & Security Rules

1. **B2B Only**: SCRAPIO connects factories / manufacturing units (sellers) with verified industrial buyers, recyclers, and processors. No household or doorstep kabadi pickup.
2. **SCRAPIO-Managed Transportation**: SCRAPIO coordinates transport internally (`transport_jobs`). Do **not** build a public tempo-driver marketplace or claim fleet ownership.
3. **Never Trust Client Roles or Status Writes**:
   - Never accept `role` from client requests or user-editable metadata.
   - Derive permissions strictly from `auth.uid()` + `business_members` + server-managed internal staff roles (`admin`, `operations`).
   - Block direct client `UPDATE` on status columns (`verification_status`, `scrap_listings.status`, `offers.status`, `transactions.status`, `transport_jobs.status`). All status changes must go through server-side **PostgreSQL RPCs or Edge Functions**.
4. **Keep Secrets Server-Side**:
   - Mobile app uses **only** `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`.
   - **Never** expose `SUPABASE_SERVICE_ROLE_KEY` or third-party API keys in the mobile app.
5. **No Fake Features & Cost Discipline**:
   - Start with email/password Auth (and email reset/OTP only after SMTP is configured). Do not integrate paid SMS/WhatsApp, paid map routing, or payment gateways without project owner approval.
   - Do not hardcode commission percentages, GST/TDS/TCS rules, or HSN mappings. Keep fee rules configurable and **inactive** by default.

---

## 2. Frontend Alignment Contract

The frontend already defines exact TypeScript types, validation schemas, and status transition rules that the database must match:

- **Domain types & status enums**: `src/types/domain.ts`
- **Status transition matrix**: `src/lib/transitions/stateMachine.ts`
- **Validation rules**: `src/lib/validation/schemas.ts`
- **Supabase client**: `src/lib/supabase/client.ts` (uses `expo-secure-store` on iOS/Android)
- **Auth context**: `src/lib/auth/AuthContext.tsx`

---

## 3. Recommended Directory Layout (`supabase/`)

Create all backend definitions in version control under `/supabase`:

```text
supabase/
├── config.toml
├── seed.sql                     # Clearly labeled development-only seed data
├── migrations/
│   ├── 0001_core_identity.sql
│   ├── 0002_marketplace_offers.sql
│   ├── 0003_transactions_transport.sql
│   ├── 0004_finance_tax_economics.sql
│   ├── 0005_privacy_audit_comms.sql
│   ├── 0006_rls_policies.sql
│   ├── 0007_transition_rpcs.sql
│   └── 0008_storage_buckets.sql
└── functions/                   # Optional Edge Functions (email alerts, admin ops, scheduled expiry)
```

---

## 4. Database Schema (27 Tables)

Use PostgreSQL migrations with foreign keys, `NOT NULL` constraints, `CHECK` constraints, and indexes.

### A. Identity, Business Onboarding & Account Governance
| Table | Purpose |
|---|---|
| `profiles` | `id` (`auth.users.id`), `full_name`, `email`, `contact_phone` (not marked verified until genuinely verified), `internal_role` (`null` \| `'admin'` \| `'operations'`), `preferred_locale` (`'en'` \| `'hi'` \| `'gu'`), `account_state` |
| `businesses` | `id`, `display_name`, `legal_name`, `business_type`, `city`, `state`, `region_label`, `exact_address`, `primary_contact_phone`, `primary_contact_email`, `verification_status` (`not_submitted` \| `under_review` \| `approved` \| `rejected` \| `more_information_required` \| `suspended`), `created_at` |
| `business_members` | `business_id`, `user_id`, `member_role` (`seller` \| `buyer`), `is_owner`, `status` |
| `business_documents` | `business_id`, `doc_type`, `storage_path`, `mime_type`, `file_size_bytes`, `review_state`, `reviewer_notes`, `uploaded_by` |
| `business_invitations` | `business_id`, `invited_email`, `member_role`, `token_hash`, `status` (`pending` \| `accepted` \| `revoked` \| `expired`), `expires_at`, `created_by` — **must be time-limited and single-use** |
| `account_deletion_requests` | `user_id`, `business_id`, `reason`, `status`, `requested_at`, `reviewed_by` — **retention-aware: anonymize personal info where appropriate; never immediately hard-delete transaction, invoice, tax, or audit records** |

### B. Marketplace, Categories & Offers
| Table | Purpose |
|---|---|
| `scrap_categories` | Admin-managed categories (`id`, `code`, `name`, `description`, `is_active`) |
| `scrap_listings` | `seller_business_id`, `category_id`, `title`, `description`, `grade_or_condition`, `original_quantity`, `reserved_quantity`, `committed_quantity`, `remaining_quantity`, `unit` (`MT` \| `kg` \| `lot`), `broad_location`, `availability_window`, `expires_at`, `status` |
| `scrap_media` | `listing_id`, `storage_path`, `mime_type`, `sort_order` |
| `buyer_requirements` | `buyer_business_id`, `category_id`, `material_notes`, `estimated_quantity`, `unit`, `preferred_regions`, `status` |
| `offers` | `listing_id`, `buyer_business_id`, `offered_quantity`, `unit`, `price_basis`, `offered_price_per_unit`, `currency` (`INR`), `terms`, `expires_at`, `created_by_role`, `previous_offer_id` (self-FK for counter-offer trail), `status` |
| `offer_revisions` | Optional normalized snapshot table if not storing immutable linked rows in `offers` |

> **Atomic Quantity Reservation Rule:** When an offer is accepted / confirmed, reserve or decrement `reserved_quantity` / `committed_quantity` / `remaining_quantity` inside a **single PostgreSQL transaction** (`SELECT ... FOR UPDATE` on `scrap_listings`) so concurrent offers cannot oversell a lot.

### C. Transactions & SCRAPIO-Coordinated Transport
| Table | Purpose |
|---|---|
| `transactions` | `reference_code`, `listing_id`, `offer_id`, `seller_business_id`, `buyer_business_id`, `quantity`, `unit`, `agreed_rate_per_unit`, `currency`, `status`, `confirmed_by`, `confirmed_at` |
| `transport_jobs` | `transaction_id`, `planned_pickup_window`, `pickup_address_snapshot`, `delivery_address_snapshot`, `internal_vehicle_arrangement`, `delay_or_exception_notes`, `status`, `assigned_ops_user_id` |
| `weighment_records` | `transaction_id`, `transport_job_id`, `gross_weight`, `tare_weight`, `net_weight`, `unit`, `source_type`, `measured_at`, `evidence_storage_path`, `notes`, `recorded_by` |
| `delivery_confirmations` | `transaction_id`, `transport_job_id`, `delivered_at`, `receiver_name`, `condition_notes`, `evidence_storage_path`, `confirmed_by` |
| `transaction_status_history` | Immutable log: `entity_type`, `entity_id`, `previous_status`, `new_status`, `actor_user_id`, `actor_role`, `reason`, `created_at` |

### D. Finance, Tax Records & Deal-Level SCRAPIO Economics
| Table | Purpose |
|---|---|
| `business_tax_profiles` | `business_id`, `legal_name`, `billing_address`, `gstin`, `review_state` (`pending_review` \| `reviewed` \| `needs_update`), `version`, `updated_by` |
| `transaction_tax_lines` | `transaction_id`, `material_description`, `hsn_code`, `quantity`, `unit`, `taxable_value`, `cgst_rate`, `cgst_amount`, `sgst_rate`, `sgst_amount`, `igst_rate`, `igst_amount`, `tds_tcs_type`, `tds_tcs_rate`, `tds_tcs_amount`, `tax_treatment_state`, `updated_by` |
| `invoices` | `transaction_id`, `invoice_number`, `invoice_date`, `invoice_type`, `issuer_party`, `recipient_party`, `taxable_value`, `tax_total`, `grand_total`, `file_storage_path`, `created_by` |
| `eway_bills` | `transaction_id`, `eway_bill_number`, `generated_at`, `valid_until`, `transporter_details`, `vehicle_number`, `file_storage_path` |
| `deal_charges` | `transaction_id`, `charge_type` (`commission` \| `transport` \| `adjustment`), `label`, `calculation_basis`, `rate_or_formula`, `quoted_amount`, `final_amount`, `payer`, `billing_party`, `internal_partner_cost` (**admin/finance only!**), `tax_treatment`, `invoice_reference`, `status` (`inactive_config` \| `pending` \| `invoiced` \| `collected`) |
| `settlements` | `transaction_id`, `amount_due`, `payment_reference`, `status` (`pending` \| `partial` \| `settled`), `settled_at`, `recorded_by` |

> **Important Tax & Fee Safeguards:**
> - Never hardcode GST rates, HSN mappings, or TDS/TCS applicability.
> - Keep `deal_charges` fee rules configurable and `inactive_config` until confirmed by the project owner.
> - Never expose `internal_partner_cost` or SCRAPIO margin to sellers or buyers in RLS or API responses.

### E. Privacy, Notifications & Audit
| Table | Purpose |
|---|---|
| `contact_disclosure_logs` | `transaction_id`, `disclosed_business_id`, `recipient_user_id`, `disclosed_fields`, `reason`, `is_break_glass`, `created_at` |
| `notifications` | `user_id`, `title`, `body`, `category`, `entity_type`, `entity_id`, `is_read`, `created_at` |
| `support_cases` | `transaction_id`, `raised_by_business_id`, `case_type` (`dispute` \| `cancellation` \| `exception`), `description`, `status`, `resolution_notes` |
| `audit_logs` | Immutable audit trail for admin/ops approvals, tax edits, break-glass contact reads, and exceptional transitions |

---

## 5. Governed Status Transition Matrix (Implement via PostgreSQL RPCs)

Implement a central transition function (e.g. `transition_entity_status(entity_type, entity_id, target_status, reason, metadata)`) that checks:
1. Caller's `auth.uid()` and server-side role.
2. Current state -> target state is in the allowed matrix (matching `src/lib/transitions/stateMachine.ts`):
   - **Listing**: `draft -> [submitted, closed]`, `submitted -> [under_review, changes_requested, closed]`, `under_review -> [approved, changes_requested, rejected]`, `approved -> [matched, closed]`, `changes_requested -> [submitted, closed]`, `matched -> [closed]`
   - **Offer**: `submitted/under_review/countered -> [accepted, rejected, countered, withdrawn, expired]`; **must check `expires_at > now()` server-side before accepting**
   - **Transaction**: `pending_confirmation -> [confirmed, cancelled]`, `confirmed -> [transport_planning, cancelled, disputed]`, `transport_planning -> [pickup_scheduled, cancelled, disputed]`, `pickup_scheduled -> [picked_up, cancelled, disputed]`, `picked_up -> [in_transit, disputed]`, `in_transit -> [delivered, disputed]`, `delivered -> [verification_pending, disputed]`, `verification_pending -> [settlement_pending, disputed]`, `settlement_pending -> [completed, disputed]`, `disputed -> [verification_pending, settlement_pending, cancelled]`
   - **Transport**: `planning -> [scheduled, cancelled]`, `scheduled -> [pickup_in_progress, delayed, cancelled]`, `pickup_in_progress -> [picked_up, delayed, cancelled]`, `picked_up -> [in_transit, delayed]`, `in_transit -> [delivered, delayed]`, `delayed -> [scheduled, pickup_in_progress, in_transit, delivered, cancelled]`
3. Writes an immutable row to `transaction_status_history` and `audit_logs`.

---

## 6. Row Level Security (RLS) & Staged Contact Disclosure

Enable `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;` on **all 27 tables**:

- **Business isolation**:
  - Sellers/buyers can only read/write rows tied to `business_id` where they are an active member in `business_members`.
  - Offers are private: visible only to the submitting buyer business, the listing's seller business (with masked buyer contact before confirmation), and SCRAPIO admin/operations.
- **Verification gate**:
  - Only businesses with `businesses.verification_status = 'approved'` can publish listings or submit offers.
- **Staged Contact Disclosure**:
  - Expose listings to buyers via a PostgreSQL `VIEW` or `RPC` (`get_approved_listings_public`) that returns `seller_public_label` and `broad_location`, **never** returning `exact_address`, `primary_contact_phone`, or `primary_contact_email`.
  - Only after `transactions.status >= 'confirmed'` (and per operational milestone), allow `get_disclosed_counterparty_contact(transaction_id)` which verifies caller membership, logs an entry in `contact_disclosure_logs`, and returns only the authorized operational contact fields.
- **Storage Buckets**:
  - Create **private** buckets: `business-documents`, `invoices-tax-docs`, `weighment-proofs`.
  - Validate file MIME types (`application/pdf`, `image/jpeg`, `image/png`) and max size (`10 MB`) in bucket config / Edge Functions.
  - Serve private files exclusively via short-lived signed URLs after checking RLS/membership.

---

## 7. Connecting Backend to This Frontend

Once your Supabase migrations and RPCs are ready:
1. Copy `.env.example` to `.env` in the repo root and set:
   ```bash
   EXPO_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
   EXPO_PUBLIC_APP_ENV=development
   ```
2. Replace the placeholder error messages in:
   - `src/lib/auth/AuthContext.tsx` (load user's `profiles` + `business_members` + `businesses` after login)
   - `src/app/(app)/**` screens (replace `DEV_*` preview arrays with typed Supabase queries and `supabase.rpc(...)` calls)
3. Keep `src/lib/dev/sampleData.ts` strictly inside `__DEV__` fallback or remove once live dev seed data is active.

---

## 8. Minimum Backend Verification Checklist

Before marking Phase 2+ complete, run automated SQL/integration tests verifying:
- [ ] Seller A cannot read/modify Seller B's draft listings or KYC documents.
- [ ] Buyer A cannot read Buyer B's private offers.
- [ ] Sellers and buyers cannot call admin approval or transport status update RPCs.
- [ ] Direct `UPDATE` on `status` / `verification_status` columns from authenticated client JWT fails.
- [ ] Expired offers and expired listings are rejected server-side (`expires_at <= now()`).
- [ ] Concurrent partial-quantity offers cannot exceed `scrap_listings.remaining_quantity`.
- [ ] Pre-confirmation queries never leak phone, email, or exact facility address.
- [ ] Private storage bucket downloads fail without authorization or valid signed URL.
- [ ] `deal_charges.internal_partner_cost` is inaccessible to non-admin/finance users.
