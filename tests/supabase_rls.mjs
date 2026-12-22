import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
/* eslint-disable import/no-unresolved, no-unused-vars */
import { PGlite } from '@electric-sql/pglite';

const ROOT = process.cwd();

function loadSql(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

async function createBootstrappedDb() {
  const db = new PGlite();

  // Stub Supabase auth & storage schemas/roles for local PostgreSQL verification
  await db.exec(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        CREATE ROLE anon NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
        CREATE ROLE service_role NOLOGIN;
      END IF;
    END $$;

    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE SCHEMA IF NOT EXISTS storage;

    CREATE TABLE IF NOT EXISTS auth.users (
      id UUID PRIMARY KEY,
      email TEXT,
      raw_user_meta_data JSONB DEFAULT '{}'::jsonb
    );

    CREATE OR REPLACE FUNCTION auth.uid()
    RETURNS UUID
    LANGUAGE sql
    STABLE
    AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;

    CREATE TABLE IF NOT EXISTS storage.buckets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      public BOOLEAN DEFAULT FALSE,
      file_size_limit BIGINT,
      allowed_mime_types TEXT[]
    );

    CREATE TABLE IF NOT EXISTS storage.objects (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id TEXT NOT NULL REFERENCES storage.buckets(id),
      name TEXT NOT NULL,
      owner UUID,
      created_at TIMESTAMPTZ DEFAULT now()
    );

    ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

    CREATE OR REPLACE FUNCTION storage.foldername(name TEXT)
    RETURNS TEXT[]
    LANGUAGE sql
    IMMUTABLE
    AS $$
      SELECT string_to_array(name, '/');
    $$;

    GRANT USAGE ON SCHEMA public, auth, storage TO anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
    GRANT SELECT ON storage.buckets TO authenticated;
  `);

  const migrations = [
    'supabase/migrations/0001_core_identity.sql',
    'supabase/migrations/0002_marketplace_offers.sql',
    'supabase/migrations/0003_transactions_transport.sql',
    'supabase/migrations/0004_finance_tax_economics.sql',
    'supabase/migrations/0005_privacy_audit_comms.sql',
    'supabase/migrations/0006_rls_policies.sql',
    'supabase/migrations/0007_transition_rpcs.sql',
    'supabase/migrations/0008_storage_buckets.sql',
    'supabase/migrations/0009_rpc_views_helpers.sql',
    'supabase/seed.sql',
  ];

  for (const m of migrations) {
    await db.exec(loadSql(m));
  }

  // Re-grant table permissions for newly created tables (while preserving column revokes from 0006)
  await db.exec(`
    GRANT USAGE ON SCHEMA public, storage TO anon, authenticated;
    GRANT SELECT, INSERT, UPDATE, DELETE ON
      public.profiles, public.businesses, public.business_members,
      public.business_documents, public.account_deletion_requests,
      public.scrap_categories, public.scrap_listings, public.scrap_media,
      public.buyer_requirements, public.offers, public.offer_revisions,
      public.transactions, public.transport_jobs, public.weighment_records,
      public.delivery_confirmations, public.transaction_status_history,
      public.business_tax_profiles, public.transaction_tax_lines,
      public.invoices, public.eway_bills, public.settlements,
      public.contact_disclosure_logs, public.notifications,
      public.support_cases, public.audit_logs
    TO authenticated;
    GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;
  `);

  return db;
}

async function asUser(db, userId, fn) {
  await db.exec('BEGIN');
  try {
    await db.exec(`SET LOCAL ROLE authenticated;`);
    await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true);`, [userId]);
    const res = await fn();
    await db.exec('COMMIT');
    return res;
  } catch (err) {
    await db.exec('ROLLBACK');
    throw err;
  }
}

test('Phase 2 PostgreSQL migrations, RLS isolation, transition matrix, privacy & storage checks', async (t) => {
  const db = await createBootstrappedDb();
  t.after(async () => {
    await db.close();
  });

  // Verify all 27 public tables exist and have RLS enabled
  const rlsCheck = await db.query(`
    SELECT tablename, rowsecurity
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename;
  `);
  assert.equal(rlsCheck.rows.length, 27, 'Expected exactly 27 tables in public schema');
  for (const row of rlsCheck.rows) {
    assert.equal(row.rowsecurity, true, `RLS must be enabled on ${row.tablename}`);
  }

  // Create test users via auth.users (testing handle_new_user trigger ignores forged admin role!)
  const sellerA = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const sellerB = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const buyerA = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  const buyerB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';
  const adminU = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
  const opsU = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2';
  const inviteeU = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';

  await db.query(
    `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
      ($1, 'sellerA@factory.in', '{"full_name":"Seller A","pending_business_name":"Alpha Stamping Pvt Ltd","requested_role":"seller","internal_role":"admin"}'::jsonb),
      ($2, 'sellerB@factory.in', '{"full_name":"Seller B","pending_business_name":"Beta Forgings LLP","requested_role":"seller"}'::jsonb),
      ($3, 'buyerA@recycler.in', '{"full_name":"Buyer A","pending_business_name":"Shakti Re-Rollers","requested_role":"buyer"}'::jsonb),
      ($4, 'buyerB@recycler.in', '{"full_name":"Buyer B","pending_business_name":"Apex Smelters","requested_role":"buyer"}'::jsonb),
      ($5, 'admin@scrapio.in', '{"full_name":"SCRAPIO Admin"}'::jsonb),
      ($6, 'ops@scrapio.in', '{"full_name":"SCRAPIO Ops"}'::jsonb),
      ($7, 'teammate@factory.in', '{"full_name":"Plant Ops"}'::jsonb)`,
    [sellerA, sellerB, buyerA, buyerB, adminU, opsU, inviteeU],
  );

  // Confirm trigger ignored forged internal_role='admin' from sellerA metadata
  const sellerAProf = await db.query(`SELECT internal_role FROM public.profiles WHERE id = $1`, [sellerA]);
  assert.equal(sellerAProf.rows[0].internal_role, null);

  // Assign real server-side staff roles as superuser
  await db.query(`UPDATE public.profiles SET internal_role = 'admin' WHERE id = $1`, [adminU]);
  await db.query(`UPDATE public.profiles SET internal_role = 'operations' WHERE id = $1`, [opsU]);

  // Lookup auto-created business IDs
  const getBiz = async (uid) => {
    const r = await db.query(`SELECT business_id FROM public.business_members WHERE user_id = $1`, [uid]);
    return r.rows[0].business_id;
  };
  const bizSellerA = await getBiz(sellerA);
  const bizSellerB = await getBiz(sellerB);
  const bizBuyerA = await getBiz(buyerA);
  const bizBuyerB = await getBiz(buyerB);

  // Update Seller A & Buyer A contact details (exact_address, phone, email must stay masked pre-confirmation!)
  await asUser(db, sellerA, async () => {
    await db.query(
      `SELECT public.upsert_business_profile('Alpha Stamping', 'Alpha Stamping Pvt Ltd', 'factory', 'Rajkot', 'Gujarat', 'Rajkot Industrial Estate', 'Plot 14, Secret Shed, Rajkot', '+919999000111', '24AAAAA0000A1Z5')`,
    );
  });
  await asUser(db, buyerA, async () => {
    await db.query(
      `SELECT public.upsert_business_profile('Shakti Re-Rollers', 'Shakti Re-Rollers LLP', 'recycler', 'Ahmedabad', 'Gujarat', 'Changodar GIDC', 'Survey 82, Changodar', '+919999000222', '24BBBBB0000B1Z5')`,
    );
  });

  // 1. Direct UPDATE on verification_status or internal_role from authenticated JWT MUST FAIL
  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(`UPDATE public.businesses SET verification_status = 'approved' WHERE id = $1`, [bizSellerA]);
      }),
    /forbidden/i,
  );
  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(`UPDATE public.profiles SET internal_role = 'admin' WHERE id = $1`, [sellerA]);
      }),
    /forbidden/i,
  );

  // 2. Upload KYC doc & submit verification; Seller B cannot read Seller A's docs or storage
  await asUser(db, sellerA, async () => {
    await db.query(
      `INSERT INTO public.business_documents (business_id, doc_type, storage_path, mime_type, file_size_bytes, uploaded_by)
       VALUES ($1, 'gst_certificate', $2, 'application/pdf', 20480, $3)`,
      [bizSellerA, `${bizSellerA}/gst.pdf`, sellerA],
    );
    await db.query(
      `INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('business-documents', $1, $2)`,
      [`${bizSellerA}/gst.pdf`, sellerA],
    );
    await db.query(`SELECT public.submit_business_verification($1)`, [bizSellerA]);
  });

  // Seller B cannot read Seller A's business_documents or storage object
  const sellerBDocs = await asUser(db, sellerB, async () => {
    const r1 = await db.query(`SELECT * FROM public.business_documents WHERE business_id = $1`, [bizSellerA]);
    const r2 = await db.query(`SELECT * FROM storage.objects WHERE bucket_id = 'business-documents'`);
    return { docs: r1.rows.length, objs: r2.rows.length };
  });
  assert.equal(sellerBDocs.docs, 0);
  assert.equal(sellerBDocs.objs, 0);

  // Seller B cannot upload into Seller A's storage prefix
  await assert.rejects(
    () =>
      asUser(db, sellerB, async () => {
        await db.query(
          `INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('business-documents', $1, $2)`,
          [`${bizSellerA}/forged.pdf`, sellerB],
        );
      }),
  );

  // Seller A cannot call admin verification decision
  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(`SELECT public.admin_decide_business_verification($1, 'approved', 'self approve')`, [bizSellerA]);
      }),
    /Only SCRAPIO admins/i,
  );

  // Verification gate: unapproved Seller A cannot publish a listing
  const catId = '11111111-1111-4111-8111-111111111101';
  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(
          `SELECT public.create_scrap_listing($1, 'CRCA Sheet Offcuts', 'Clean cold rolled offcuts from press', 'Dry CRCA', 18, 'MT', 'Rajkot Region', 'Mon-Sat 9-5', TRUE)`,
          [catId],
        );
      }),
    /Business verification approval is required/i,
  );

  // Approve Seller A, Buyer A, Buyer B via Admin
  for (const bizId of [bizSellerA, bizBuyerA, bizBuyerB]) {
    await asUser(db, adminU, async () => {
      await db.query(
        `SELECT public.admin_decide_business_verification($1, 'approved', 'Verified KYC records')`,
        [bizId],
      );
    });
  }

  // 3. Seller A creates draft listing + submitted listing; Seller B cannot read Seller A's draft
  const draftId = await asUser(db, sellerA, async () => {
    const r = await db.query(
      `SELECT (public.create_scrap_listing($1, 'Draft Lot Secret', 'Private draft lot details here', 'Dry', 5, 'MT', 'Rajkot', 'Mon-Sat', FALSE)).id AS id`,
      [catId],
    );
    return r.rows[0].id;
  });
  const sellerBReadsDraft = await asUser(db, sellerB, async () => {
    const r = await db.query(`SELECT * FROM public.scrap_listings WHERE id = $1`, [draftId]);
    return r.rows.length;
  });
  assert.equal(sellerBReadsDraft, 0);

  // Seller A submits listing -> Admin reviews -> approves
  const listingId = await asUser(db, sellerA, async () => {
    const r = await db.query(
      `SELECT (public.create_scrap_listing($1, 'CRCA Sheet Punching Offcuts', 'Clean press shop CRCA offcuts stored indoors', 'Dry segregated', 10, 'MT', 'Rajkot Region, Gujarat', 'Mon-Sat 09:00-17:00', TRUE)).id AS id`,
      [catId],
    );
    return r.rows[0].id;
  });

  // Seller cannot self-approve listing
  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(`SELECT public.transition_entity_status('listing', $1, 'approved')`, [listingId]);
      }),
  );

  await asUser(db, adminU, async () => {
    await db.query(`SELECT public.transition_entity_status('listing', $1, 'under_review', 'Checking photos')`, [listingId]);
    await db.query(`SELECT public.transition_entity_status('listing', $1, 'approved', 'Looks clean')`, [listingId]);
  });

  // 4. Masked public listing check: phone, email, exact_address never exposed!
  const publicListings = await asUser(db, buyerA, async () => {
    const r = await db.query(`SELECT * FROM public.get_approved_listings_public()`);
    return r.rows;
  });
  assert.equal(publicListings.length, 1);
  assert.equal(publicListings[0].broad_location, 'Rajkot Region, Gujarat');
  assert.match(publicListings[0].seller_public_label, /^Verified Factory #/);
  assert.equal('exact_address' in publicListings[0], false);
  assert.equal('primary_contact_phone' in publicListings[0], false);
  assert.equal('primary_contact_email' in publicListings[0], false);

  // Buyer A also cannot query Seller A's businesses row directly
  const directBizRead = await asUser(db, buyerA, async () => {
    const r = await db.query(`SELECT * FROM public.businesses WHERE id = $1`, [bizSellerA]);
    return r.rows.length;
  });
  assert.equal(directBizRead, 0);

  // 5. Private offers & partial-quantity protection + expiry check
  const offerAId = await asUser(db, buyerA, async () => {
    const r = await db.query(
      `SELECT (public.submit_private_offer($1, 6, 34500, 'Ex-Factory', 48, 'Weighbridge at loading')).id AS id`,
      [listingId],
    );
    return r.rows[0].id;
  });

  // Buyer B cannot read Buyer A's private offer
  const buyerBReadsOfferA = await asUser(db, buyerB, async () => {
    const r = await db.query(`SELECT * FROM public.offers WHERE id = $1`, [offerAId]);
    return r.rows.length;
  });
  assert.equal(buyerBReadsOfferA, 0);

  // Buyer B submits a 7 MT offer while 10 MT remains -> allowed at submission,
  // but after Seller A accepts Buyer A's 6 MT (leaving 4 MT), accepting Buyer B's 7 MT MUST FAIL!
  const offerBId = await asUser(db, buyerB, async () => {
    const r = await db.query(
      `SELECT (public.submit_private_offer($1, 7, 35000, 'Ex-Factory', 48, 'Immediate dispatch')).id AS id`,
      [listingId],
    );
    return r.rows[0].id;
  });

  // Test expired offer is rejected on accept
  const expiredOfferId = await asUser(db, buyerB, async () => {
    const r = await db.query(
      `SELECT (public.submit_private_offer($1, 2, 33000, 'Ex-Factory', 1, 'Short validity')).id AS id`,
      [listingId],
    );
    return r.rows[0].id;
  });
  await db.query(`UPDATE public.offers SET expires_at = now() - interval '1 minute' WHERE id = $1`, [expiredOfferId]);

  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(`SELECT public.transition_entity_status('offer', $1, 'accepted')`, [expiredOfferId]);
      }),
    /expired/i,
  );

  // Seller A accepts Offer A (6 MT) -> remaining_quantity becomes 4 MT & transaction created
  const acceptRes = await asUser(db, sellerA, async () => {
    const r = await db.query(`SELECT public.transition_entity_status('offer', $1, 'accepted') AS res`, [offerAId]);
    return r.rows[0].res;
  });
  const txnId = acceptRes.transaction_id;
  assert.ok(txnId);

  // Seller A tries to accept Offer B (7 MT > 4 MT remaining) -> MUST FAIL
  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(`SELECT public.transition_entity_status('offer', $1, 'accepted')`, [offerBId]);
      }),
    /Insufficient remaining quantity/i,
  );

  // 6. Pre-confirmation contact disclosure MUST FAIL; Admin confirms -> contact disclosure succeeds & logs
  await assert.rejects(
    () =>
      asUser(db, buyerA, async () => {
        await db.query(`SELECT public.get_disclosed_counterparty_contact($1)`, [txnId]);
      }),
    /masked until transaction is confirmed/i,
  );

  // Seller/Buyer cannot confirm transaction or update transport
  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(`SELECT public.transition_entity_status('transaction', $1, 'confirmed')`, [txnId]);
      }),
    /Only SCRAPIO admin or operations/i,
  );

  // Admin confirms transaction -> auto-creates transport_jobs
  await asUser(db, adminU, async () => {
    await db.query(`SELECT public.transition_entity_status('transaction', $1, 'confirmed', 'Verified deal')`, [txnId]);
  });

  // Now Buyer A gets disclosed Seller A contact and entry is logged in contact_disclosure_logs
  const disclosed = await asUser(db, buyerA, async () => {
    const r = await db.query(`SELECT public.get_disclosed_counterparty_contact($1) AS data`, [txnId]);
    return r.rows[0].data;
  });
  assert.equal(disclosed.exact_address, 'Plot 14, Secret Shed, Rajkot');
  assert.equal(disclosed.primary_contact_phone, '+919999000111');

  // Operations can schedule transport, Buyer cannot
  const jobRow = await db.query(`SELECT id FROM public.transport_jobs WHERE transaction_id = $1`, [txnId]);
  const jobId = jobRow.rows[0].id;
  await assert.rejects(
    () =>
      asUser(db, buyerA, async () => {
        await db.query(`SELECT public.transition_entity_status('transport', $1, 'scheduled')`, [jobId]);
      }),
    /Only SCRAPIO admin or operations/i,
  );
  await asUser(db, opsU, async () => {
    await db.query(
      `SELECT public.transition_entity_status('transport', $1, 'scheduled', 'Vehicle assigned', '{"planned_pickup_window":"Tomorrow 10:00 IST"}'::jsonb)`,
      [jobId],
    );
  });

  // 7. deal_charges.internal_partner_cost MUST be inaccessible to non-admin/finance users
  await assert.rejects(
    () =>
      asUser(db, sellerA, async () => {
        await db.query(`SELECT internal_partner_cost FROM public.deal_charges WHERE transaction_id = $1`, [txnId]);
      }),
    /permission denied/i,
  );
  await assert.rejects(
    () =>
      asUser(db, buyerA, async () => {
        await db.query(`SELECT * FROM public.get_admin_deal_charges($1)`, [txnId]);
      }),
    /Access denied/i,
  );

  // Admin can read internal_partner_cost via get_admin_deal_charges
  const adminCharges = await asUser(db, adminU, async () => {
    const r = await db.query(`SELECT * FROM public.get_admin_deal_charges($1)`, [txnId]);
    return r.rows;
  });
  assert.equal(adminCharges.length, 2);
  assert.equal(adminCharges[0].status, 'inactive_config');

  // 8. Single-use & time-limited business invitations
  const invRes = await asUser(db, sellerA, async () => {
    const r = await db.query(
      `SELECT public.create_business_invitation($1, 'teammate@factory.in', 'seller', 24) AS inv`,
      [bizSellerA],
    );
    return r.rows[0].inv;
  });
  await asUser(db, inviteeU, async () => {
    await db.query(`SELECT public.accept_business_invitation($1)`, [invRes.token]);
  });
  // Re-using same token must fail
  await assert.rejects(
    () =>
      asUser(db, inviteeU, async () => {
        await db.query(`SELECT public.accept_business_invitation($1)`, [invRes.token]);
      }),
    /already been used/i,
  );

  // 9. Phase 6-8 E2E: Weighment, Coordinates, Delivery, Tax, Invoice, E-Way Bill, Settlement & Notifications
  await asUser(db, opsU, async () => {
    await db.query(
      `SELECT public.admin_update_transport_coordinates($1, 22.3039, 70.8022, 22.9126, 72.4418)`,
      [jobId],
    );
    await db.query(
      `SELECT public.transition_entity_status('transport', $1, 'pickup_in_progress', 'Vehicle reached gate')`,
      [jobId],
    );
    await db.query(
      `SELECT public.transition_entity_status('transport', $1, 'picked_up', 'Loaded 6 MT')`,
      [jobId],
    );
    await db.query(
      `SELECT public.record_weighment($1, 5.98, 'MT', 'loading_weighbridge', 14.5, 8.52, $2, 'Loading slip')`,
      [txnId, `${txnId}/weighment.jpg`],
    );
    await db.query(
      `SELECT public.transition_entity_status('transport', $1, 'in_transit', 'Dispatched')`,
      [jobId],
    );
    await db.query(
      `SELECT public.confirm_delivery($1, 'Mahesh Shah', 'Received dry CRCA lot', $2)`,
      [txnId, `${txnId}/delivery.jpg`],
    );
  });

  // Seller and Buyer can read get_transactions_overview() with weighment, coords, and non-sensitive charges
  const sellerTxns = await asUser(db, sellerA, async () => {
    const r = await db.query(`SELECT * FROM public.get_transactions_overview()`);
    return r.rows;
  });
  assert.equal(sellerTxns.length, 1);
  assert.equal(sellerTxns[0].status, 'delivered');
  assert.equal(Number(sellerTxns[0].weighment_net_weight), 5.98);
  assert.equal(sellerTxns[0].pickup_lat, 22.3039);

  // Admin records tax line, invoice, e-way bill, and completes settlement
  await asUser(db, adminU, async () => {
    await db.query(
      `SELECT public.transition_entity_status('transaction', $1, 'verification_pending', 'Checking delivery docs')`,
      [txnId],
    );
    await db.query(
      `SELECT public.admin_upsert_tax_line($1, 'CRCA Sheet Punching Offcuts', '7204', 5.98, 'MT', 206310, 9, 9, 0, 'none', 0, 'configured')`,
      [txnId],
    );
    await db.query(
      `SELECT public.admin_record_invoice($1, 'INV-2026-101', '2026-12-22', 'seller_tax_invoice', 'Alpha Stamping Pvt Ltd', 'Shakti Re-Rollers LLP', 206310, 37135.80)`,
      [txnId],
    );
    await db.query(
      `SELECT public.admin_record_eway_bill($1, 'EWB-241222-7788', NULL, 'SCRAPIO Ops Ref', 'GJ03XX1234')`,
      [txnId],
    );
    await db.query(
      `SELECT public.transition_entity_status('transaction', $1, 'settlement_pending', 'Docs verified')`,
      [txnId],
    );
    await db.query(
      `SELECT public.admin_record_settlement($1, 243445.80, 'UTR99887766', 'settled')`,
      [txnId],
    );
    await db.query(
      `SELECT public.transition_entity_status('transaction', $1, 'completed', 'Settled')`,
      [txnId],
    );
  });

  // Notifications exist for Seller A and can be marked read via RLS
  const notifCount = await asUser(db, sellerA, async () => {
    const r = await db.query(`SELECT id FROM public.notifications WHERE user_id = $1`, [sellerA]);
    assert.ok(r.rows.length > 0);
    await db.query(`UPDATE public.notifications SET is_read = TRUE WHERE id = $1`, [r.rows[0].id]);
    return r.rows.length;
  });
  assert.ok(notifCount > 0);

  // Retention-aware account deletion request leaves transaction, invoice, and audit_logs intact
  await asUser(db, sellerA, async () => {
    await db.query(`SELECT public.request_account_deletion($1, 'Closing plant unit')`, [bizSellerA]);
  });
  const retainedTxn = await db.query(`SELECT COUNT(*) AS cnt FROM public.transactions WHERE id = $1`, [txnId]);
  const retainedInv = await db.query(`SELECT COUNT(*) AS cnt FROM public.invoices WHERE transaction_id = $1`, [txnId]);
  const retainedAudit = await db.query(`SELECT COUNT(*) AS cnt FROM public.audit_logs WHERE entity_id = $1`, [txnId]);
  assert.equal(Number(retainedTxn.rows[0].cnt), 1);
  assert.equal(Number(retainedInv.rows[0].cnt), 1);
  assert.ok(Number(retainedAudit.rows[0].cnt) >= 1);
});
