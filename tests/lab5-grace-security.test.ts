import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { POST as submitInquiry } from "../src/app/api/inquiries/route";

const midtermTables = [
  "profiles",
  "service_categories",
  "services",
  "service_category_mappings",
  "bookings",
] as const;

const ownerA = "20000000-0000-4000-8000-000000000001";
const ownerB = "20000000-0000-4000-8000-000000000002";
const client = "20000000-0000-4000-8000-000000000003";
const admin = "20000000-0000-4000-8000-000000000004";

async function createDatabase() {
  const db = new PGlite();
  await db.exec(`CREATE ROLE anon;
    CREATE ROLE authenticated;
    CREATE ROLE service_role BYPASSRLS;
    CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
    GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;`);
  await db.exec(await readFile("supabase/migrations/20261029140000_exam_services_persistence.sql", "utf8"));
  return db;
}

async function midtermCatalog(db: PGlite) {
  const tableFilter = midtermTables.map((table) => `'${table}'`).join(", ");
  const columns = await db.query<{ table_name: string }>(`SELECT table_name, ordinal_position, column_name, data_type,
      is_nullable, column_default, character_maximum_length, numeric_precision, numeric_scale, udt_name
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name IN (${tableFilter})
    ORDER BY table_name, ordinal_position`);
  const constraints = await db.query(`SELECT c.relname AS table_name, con.conname, con.contype,
      pg_catalog.pg_get_constraintdef(con.oid, true) AS definition,
      con.condeferrable, con.condeferred, con.convalidated
    FROM pg_catalog.pg_constraint con
    JOIN pg_catalog.pg_class c ON c.oid = con.conrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN (${tableFilter})
    ORDER BY c.relname, con.conname`);
  const tableGrants = await db.query(`SELECT table_name, grantee, grantor, privilege_type, is_grantable
    FROM information_schema.table_privileges
    WHERE table_schema = 'public' AND table_name IN (${tableFilter})
    ORDER BY table_name, grantee, privilege_type, grantor`);
  const columnGrants = await db.query(`SELECT table_name, column_name, grantee, grantor, privilege_type, is_grantable
    FROM information_schema.column_privileges
    WHERE table_schema = 'public' AND table_name IN (${tableFilter})
    ORDER BY table_name, column_name, grantee, privilege_type, grantor`);
  const policies = await db.query(`SELECT c.relname AS table_name, p.polname, p.polcmd, p.polpermissive,
      p.polroles::text AS roles,
      pg_catalog.pg_get_expr(p.polqual, p.polrelid) AS using_expression,
      pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid) AS check_expression
    FROM pg_catalog.pg_policy p
    JOIN pg_catalog.pg_class c ON c.oid = p.polrelid
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN (${tableFilter})
    ORDER BY c.relname, p.polname`);
  const rowSecurity = await db.query<{ relrowsecurity: boolean }>(`SELECT c.relname AS table_name, c.relrowsecurity, c.relforcerowsecurity
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname IN (${tableFilter})
    ORDER BY c.relname`);
  return {
    columns: columns.rows,
    constraints: constraints.rows,
    tableGrants: tableGrants.rows,
    columnGrants: columnGrants.rows,
    policies: policies.rows,
    rowSecurity: rowSecurity.rows,
  };
}

async function assume(db: PGlite, role: "anon" | "authenticated" | "service_role", subject = "") {
  await db.exec("RESET ROLE");
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [subject]);
  await db.query("SELECT set_config('request.jwt.claim.role', $1, false)", [role]);
  await db.exec(`SET ROLE ${role}`);
}

async function expectSqlState(operation: Promise<unknown>, code: string) {
  await assert.rejects(operation, (error: unknown) => {
    assert.ok(typeof error === "object" && error !== null && "code" in error);
    assert.equal(error.code, code);
    return true;
  });
}

async function insertProperty(db: PGlite, id: string, ownerId: string, status = "draft") {
  await db.query(`INSERT INTO public.properties (
      property_id, owner_id, title, street, city, state, zip_code, price,
      property_type, bedrooms, bathrooms, square_feet, amenities, image_path, image_alt, status
    ) VALUES ($1, $2, $3, '1 Example Street', 'Example City', 'CA', '90001', 1500,
      'apartment', 1, 1.5, 700, ARRAY['parking'], '/images/maple-court.svg',
      'Fictional example property image', $4)`, [id, ownerId, `Fixture ${id}`, status]);
}

async function insertSponsor(db: PGlite, id: string, ownerId: string, status = "draft") {
  await db.query(`INSERT INTO public.sponsors (sponsor_id, owner_id, business_name, website_url, status)
    VALUES ($1, $2, $3, 'https://sponsor.example.com', $4)`, [id, ownerId, `Fixture ${id}`, status]);
}

async function provisionProfiles(db: PGlite) {
  for (const [id, role] of [
    [ownerA, "provider"],
    [ownerB, "merchant"],
    [client, "client"],
    [admin, "admin"],
  ]) {
    await db.query("INSERT INTO auth.users(id) VALUES ($1)", [id]);
    await db.query("INSERT INTO public.profiles(id, role) VALUES ($1, $2)", [id, role]);
  }
}

test("Lab 5 leaves every original midterm table catalog contract unchanged", async () => {
  const db = await createDatabase();
  try {
    const before = await midtermCatalog(db);
    assert.deepEqual(
      [...new Set(before.columns.map((row) => row.table_name))].sort(),
      [...midtermTables].sort(),
    );
    assert.ok(before.constraints.length > 0);
    assert.ok(before.tableGrants.length > 0);
    assert.ok(before.columnGrants.length > 0);
    assert.equal(before.policies.length, 10);
    assert.ok(before.rowSecurity.every((row) => row.relrowsecurity));

    await db.exec(await readFile("supabase/migrations/20261123000000_lab5_listing_persistence.sql", "utf8"));
    assert.deepEqual(await midtermCatalog(db), before);
  } finally {
    await db.close();
  }
});

test("owners, clients, and operators stay within Lab 5 ownership and lifecycle boundaries", async () => {
  const db = await createDatabase();
  try {
    await db.exec(await readFile("supabase/migrations/20261123000000_lab5_listing_persistence.sql", "utf8"));
    await provisionProfiles(db);

    await assume(db, "authenticated", ownerA);
    await insertProperty(db, "own-draft", ownerA);
    await insertProperty(db, "own-pending", ownerA, "pending");
    await insertProperty(db, "private-draft", ownerA);
    await insertProperty(db, "own-suspended", ownerA);
    await insertSponsor(db, "sponsor-draft", ownerA);
    await insertSponsor(db, "sponsor-pending", ownerA, "pending");
    await insertSponsor(db, "sponsor-active", ownerA);
    await insertSponsor(db, "sponsor-inactive", ownerA);
    await insertSponsor(db, "sponsor-suspended", ownerA);
    await assume(db, "authenticated", ownerB);
    await insertProperty(db, "other-draft", ownerB);

    await assume(db, "service_role", admin);
    await db.query(`UPDATE public.properties SET status = 'approved', approved_at = clock_timestamp(), approved_by = $2
      WHERE property_id = $1`, ["own-suspended", admin]);
    await db.query(`UPDATE public.properties SET status = 'suspended', approved_at = NULL, approved_by = NULL
      WHERE property_id = 'own-suspended'`);
    await db.query(`UPDATE public.sponsors SET status = 'approved', is_active = $2,
        approved_at = clock_timestamp(), approved_by = $3 WHERE sponsor_id = $1`,
      ["sponsor-active", true, admin]);
    await db.query(`UPDATE public.sponsors SET status = 'approved', is_active = $2,
        approved_at = clock_timestamp(), approved_by = $3 WHERE sponsor_id = $1`,
      ["sponsor-inactive", false, admin]);
    await db.query(`UPDATE public.sponsors SET status = 'approved', is_active = true,
        approved_at = clock_timestamp(), approved_by = $1 WHERE sponsor_id = 'sponsor-suspended'`, [admin]);
    await db.query(`UPDATE public.sponsors SET status = 'suspended', is_active = false,
        approved_at = NULL, approved_by = NULL WHERE sponsor_id = 'sponsor-suspended'`);

    await assume(db, "authenticated", ownerA);
    await db.query(`INSERT INTO public.property_sponsors(property_id, sponsor_id)
      VALUES ('own-draft', 'sponsor-active'), ('own-pending', 'sponsor-active'),
        ('private-draft', 'sponsor-active')`);
    await expectSqlState(db.query(`INSERT INTO public.property_sponsors(property_id, sponsor_id)
      VALUES ('own-draft', 'sponsor-inactive')`), "42501");
    await expectSqlState(db.query(`INSERT INTO public.property_sponsors(property_id, sponsor_id)
      VALUES ('own-draft', 'sponsor-active')`), "23505");

    await assume(db, "service_role", admin);
    await db.query(`UPDATE public.properties SET status = 'approved', approved_at = clock_timestamp(), approved_by = $2
      WHERE property_id = $1`, ["own-draft", admin]);

    await assume(db, "authenticated", ownerA);
    const pendingEdit = await db.query(`UPDATE public.properties SET title = 'Updated Pending Fixture'
      WHERE property_id = 'own-pending' RETURNING property_id`);
    assert.equal(pendingEdit.rows.length, 1);
    const pendingSponsorEdit = await db.query(`UPDATE public.sponsors SET business_name = 'Updated Pending Sponsor'
      WHERE sponsor_id = 'sponsor-pending' RETURNING sponsor_id`);
    assert.equal(pendingSponsorEdit.rows.length, 1);
    await expectSqlState(db.query(`UPDATE public.properties SET status = 'approved'
      WHERE property_id = 'own-pending'`), "42501");
    await expectSqlState(db.query(`UPDATE public.sponsors SET status = 'approved'
      WHERE sponsor_id = 'sponsor-pending'`), "42501");
    await expectSqlState(db.query(`UPDATE public.sponsors SET is_active = true
      WHERE sponsor_id = 'sponsor-pending'`), "42501");

    await expectSqlState(insertProperty(db, "forged-owner", ownerB), "42501");
    await expectSqlState(db.query(`UPDATE public.properties SET owner_id = $1
      WHERE property_id = 'own-pending'`, [ownerB]), "42501");
    await expectSqlState(db.query(`UPDATE public.properties SET property_id = 'renamed-fixture'
      WHERE property_id = 'own-pending'`), "42501");
    await expectSqlState(db.query(`UPDATE public.properties SET created_at = clock_timestamp()
      WHERE property_id = 'own-pending'`), "42501");
    await expectSqlState(db.query(`UPDATE public.properties SET updated_at = clock_timestamp()
      WHERE property_id = 'own-pending'`), "42501");
    await expectSqlState(db.query(`INSERT INTO public.properties (
        property_id, owner_id, title, street, city, state, zip_code, price,
        property_type, bedrooms, bathrooms, square_feet, image_path, image_alt,
        approved_at, approved_by, created_at
      ) VALUES ('forged-metadata', $1, 'Fixture forged metadata', '1 Example Street',
        'Example City', 'CA', '90001', 1500, 'apartment', 1, 1, 700,
        '/images/maple-court.svg', 'Fictional example property image', clock_timestamp(), $2, clock_timestamp())`,
      [ownerA, admin]), "42501");

    await assume(db, "authenticated", ownerB);
    assert.deepEqual((await db.query("SELECT property_id FROM public.properties ORDER BY property_id")).rows, [
      { property_id: "other-draft" },
      { property_id: "own-draft" },
    ]);
    assert.deepEqual((await db.query("SELECT sponsor_id FROM public.sponsors ORDER BY sponsor_id")).rows, [
      { sponsor_id: "sponsor-active" },
    ]);
    assert.deepEqual((await db.query("SELECT property_id, sponsor_id FROM public.property_sponsors")).rows, [
      { property_id: "own-draft", sponsor_id: "sponsor-active" },
    ]);
    assert.equal((await db.query("SELECT property_id FROM public.properties WHERE property_id = 'private-draft'")).rows.length, 0);
    assert.equal((await db.query(`UPDATE public.properties SET title = 'Cross-owner edit'
      WHERE property_id = 'private-draft' RETURNING property_id`)).rows.length, 0);
    assert.equal((await db.query("DELETE FROM public.properties WHERE property_id = 'private-draft' RETURNING property_id")).rows.length, 0);
    assert.equal((await db.query(`DELETE FROM public.property_sponsors
      WHERE property_id = 'private-draft' AND sponsor_id = 'sponsor-active' RETURNING property_id`)).rows.length, 0);
    assert.equal((await db.query("SELECT sponsor_id FROM public.sponsors WHERE sponsor_id = 'sponsor-draft'")).rows.length, 0);
    assert.equal((await db.query(`UPDATE public.sponsors SET business_name = 'Cross-owner edit'
      WHERE sponsor_id = 'sponsor-draft' RETURNING sponsor_id`)).rows.length, 0);
    assert.equal((await db.query("DELETE FROM public.sponsors WHERE sponsor_id = 'sponsor-draft' RETURNING sponsor_id")).rows.length, 0);
    await expectSqlState(db.query(`INSERT INTO public.property_sponsors(property_id, sponsor_id)
      VALUES ('private-draft', 'sponsor-active')`), "42501");
    await expectSqlState(insertSponsor(db, "forged-sponsor", ownerA), "42501");

    await assume(db, "authenticated", ownerA);
    assert.equal((await db.query("DELETE FROM public.properties WHERE property_id = 'own-pending' RETURNING property_id")).rows.length, 1);
    assert.equal((await db.query("SELECT property_id FROM public.property_sponsors WHERE property_id = 'own-pending'")).rows.length, 0);
    assert.equal((await db.query("DELETE FROM public.sponsors WHERE sponsor_id = 'sponsor-pending' RETURNING sponsor_id")).rows.length, 1);
    assert.equal((await db.query<{ owns: boolean }>("SELECT public.lab5_owns_property('own-draft') AS owns")).rows[0].owns, true);

    assert.equal((await db.query(`UPDATE public.properties SET title = 'Approved row edit'
      WHERE property_id = 'own-draft' RETURNING property_id`)).rows.length, 0);
    assert.equal((await db.query("DELETE FROM public.properties WHERE property_id = 'own-draft' RETURNING property_id")).rows.length, 0);
    assert.equal((await db.query(`UPDATE public.properties SET title = 'Suspended row edit'
      WHERE property_id = 'own-suspended' RETURNING property_id`)).rows.length, 0);
    assert.equal((await db.query("DELETE FROM public.properties WHERE property_id = 'own-suspended' RETURNING property_id")).rows.length, 0);
    assert.equal((await db.query(`UPDATE public.sponsors SET business_name = 'Approved sponsor edit'
      WHERE sponsor_id = 'sponsor-active' RETURNING sponsor_id`)).rows.length, 0);
    assert.equal((await db.query("DELETE FROM public.sponsors WHERE sponsor_id = 'sponsor-active' RETURNING sponsor_id")).rows.length, 0);
    assert.equal((await db.query(`UPDATE public.sponsors SET business_name = 'Suspended sponsor edit'
      WHERE sponsor_id = 'sponsor-suspended' RETURNING sponsor_id`)).rows.length, 0);
    assert.equal((await db.query("DELETE FROM public.sponsors WHERE sponsor_id = 'sponsor-suspended' RETURNING sponsor_id")).rows.length, 0);
    assert.equal((await db.query("DELETE FROM public.property_sponsors WHERE property_id = 'own-draft' RETURNING property_id")).rows.length, 0);

    await assume(db, "authenticated", client);
    await expectSqlState(db.query(`INSERT INTO public.inquiries
      (property_id, requester_id, requester_name, requester_email, message)
      VALUES ('own-draft', $1, 'Fictional Client', 'client@example.test', 'A fictional classroom inquiry.')`,
      [ownerB]), "42501");
    await expectSqlState(db.query(`INSERT INTO public.inquiries
      (property_id, requester_id, requester_name, requester_email, message)
      VALUES ('other-draft', $1, 'Fictional Client', 'client@example.test', 'A fictional classroom inquiry.')`,
      [client]), "42501");
    await expectSqlState(db.query(`INSERT INTO public.inquiries
      (id, property_id, requester_id, requester_name, requester_email, message)
      VALUES (gen_random_uuid(), 'own-draft', $1, 'Fictional Client', 'client@example.test', 'A fictional classroom inquiry.')`,
      [client]), "42501");
    await expectSqlState(db.query(`INSERT INTO public.inquiries
      (property_id, requester_id, requester_name, requester_email, message, created_at)
      VALUES ('own-draft', $1, 'Fictional Client', 'client@example.test', 'A fictional classroom inquiry.', clock_timestamp())`,
      [client]), "42501");
    assert.equal((await db.query<{ id: string }>("SELECT auth.uid() AS id")).rows[0].id, client);
    assert.deepEqual((await db.query<{ role: string }>("SELECT role FROM public.profiles WHERE id = auth.uid()")).rows, [{ role: "client" }]);
    assert.deepEqual((await db.query<{ status: string }>("SELECT status FROM public.properties WHERE property_id = 'own-draft'")).rows, [{ status: "approved" }]);
    assert.deepEqual((await db.query<{ requester_matches: boolean; client_profile: boolean; approved_property: boolean }>(`SELECT
      $1::uuid = (SELECT auth.uid()) AS requester_matches,
      EXISTS (SELECT 1 FROM public.profiles WHERE id = (SELECT auth.uid()) AND role = 'client') AS client_profile,
      EXISTS (SELECT 1 FROM public.properties p WHERE p.property_id = 'own-draft' AND p.status = 'approved') AS approved_property`,
      [client])).rows, [{
      requester_matches: true,
      client_profile: true,
      approved_property: true,
    }]);
    await db.query(`INSERT INTO public.inquiries
      (property_id, requester_id, requester_name, requester_email, message)
      VALUES ('own-draft', $1, 'Fictional Client', 'client@example.test', 'A fictional classroom inquiry.')`, [client]);
    assert.equal((await db.query("SELECT id FROM public.inquiries")).rows.length, 0);

    await assume(db, "authenticated", ownerA);
    assert.equal((await db.query("SELECT id, property_id FROM public.inquiries")).rows.length, 1);
    await assume(db, "authenticated", ownerB);
    assert.equal((await db.query("SELECT id, property_id FROM public.inquiries")).rows.length, 0);
    await assume(db, "authenticated", admin);
    assert.equal((await db.query("SELECT id, property_id FROM public.inquiries")).rows.length, 0);

    await assume(db, "anon");
    assert.deepEqual((await db.query("SELECT property_id FROM public.properties ORDER BY property_id")).rows, [
      { property_id: "own-draft" },
    ]);
    assert.deepEqual((await db.query("SELECT sponsor_id FROM public.sponsors ORDER BY sponsor_id")).rows, [
      { sponsor_id: "sponsor-active" },
    ]);
    assert.deepEqual((await db.query("SELECT property_id, sponsor_id FROM public.property_sponsors")).rows, [
      { property_id: "own-draft", sponsor_id: "sponsor-active" },
    ]);
    await expectSqlState(db.query("SELECT * FROM public.inquiries"), "42501");

    await assume(db, "service_role", admin);
    assert.equal((await db.query("SELECT id FROM public.inquiries")).rows.length, 1);
    await expectSqlState(db.query("DELETE FROM public.properties WHERE property_id = 'own-draft'"), "23001");
    assert.equal((await db.query("SELECT property_id FROM public.properties WHERE property_id = 'own-draft'")).rows.length, 1);
    assert.equal((await db.query("DELETE FROM public.sponsors WHERE sponsor_id = 'sponsor-active' RETURNING sponsor_id")).rows.length, 1);
    assert.equal((await db.query("SELECT property_id FROM public.property_sponsors WHERE sponsor_id = 'sponsor-active'")).rows.length, 0);

    await assume(db, "authenticated", client);
    await expectSqlState(db.query("UPDATE public.profiles SET role = 'admin' WHERE id = $1", [client]), "42501");
    await db.exec("RESET ROLE");
    assert.equal((await db.query<{ role: string }>("SELECT role FROM public.profiles WHERE id = $1", [client])).rows[0].role, "client");
  } finally {
    await db.close();
  }
});

test("public and authenticated readers cannot select owner or moderation metadata", async () => {
  const db = await createDatabase();
  try {
    await db.exec(await readFile("supabase/migrations/20261123000000_lab5_listing_persistence.sql", "utf8"));
    await provisionProfiles(db);
    await assume(db, "authenticated", ownerA);
    await insertProperty(db, "metadata-fixture", ownerA);
    await insertSponsor(db, "metadata-sponsor", ownerA);
    await assume(db, "service_role", admin);
    await db.query(`UPDATE public.properties SET status = 'approved', approved_at = clock_timestamp(), approved_by = $2
      WHERE property_id = $1`, ["metadata-fixture", admin]);
    await db.query(`UPDATE public.sponsors SET status = 'approved', is_active = true,
        approved_at = clock_timestamp(), approved_by = $2 WHERE sponsor_id = $1`,
      ["metadata-sponsor", admin]);
    await assume(db, "anon");
    for (const column of ["owner_id", "approved_at", "approved_by", "updated_at"]) {
      await expectSqlState(db.query(`SELECT ${column} FROM public.properties LIMIT 1`), "42501");
      await expectSqlState(db.query(`SELECT ${column} FROM public.sponsors LIMIT 1`), "42501");
    }
    await assume(db, "authenticated", ownerB);
    for (const column of ["owner_id", "approved_at", "approved_by", "updated_at"]) {
      await expectSqlState(db.query(`SELECT ${column} FROM public.properties LIMIT 1`), "42501");
      await expectSqlState(db.query(`SELECT ${column} FROM public.sponsors LIMIT 1`), "42501");
    }
  } finally {
    await db.close();
  }
});

test("public listing grants do not expose creation timestamps directly", async () => {
  const db = await createDatabase();
  try {
    await db.exec(await readFile("supabase/migrations/20261123000000_lab5_listing_persistence.sql", "utf8"));
    await provisionProfiles(db);
    await assume(db, "authenticated", ownerA);
    await insertProperty(db, "timestamp-fixture", ownerA);
    await insertSponsor(db, "timestamp-sponsor", ownerA);
    await assume(db, "service_role", admin);
    await db.query(`UPDATE public.properties SET status = 'approved', approved_at = clock_timestamp(), approved_by = $2
      WHERE property_id = $1`, ["timestamp-fixture", admin]);
    await db.query(`UPDATE public.sponsors SET status = 'approved', is_active = true,
        approved_at = clock_timestamp(), approved_by = $2 WHERE sponsor_id = $1`,
      ["timestamp-sponsor", admin]);

    const exposedActors: string[] = [];
    for (const role of ["anon", "authenticated"] as const) {
      await assume(db, role, role === "authenticated" ? ownerB : "");
      for (const table of ["properties", "sponsors"] as const) {
        try {
          await db.query(`SELECT created_at FROM public.${table} LIMIT 1`);
          exposedActors.push(`${role}:${table}`);
        } catch (error) {
          if (!(typeof error === "object" && error !== null && "code" in error && error.code === "42501")) {
            throw error;
          }
        }
      }
    }
    assert.deepEqual(exposedActors, []);
  } finally {
    await db.close();
  }
});

test("inquiry HTTP payloads cannot choose requester identity or database metadata", async () => {
  const base = {
    property_id: "maple-court-apartment",
    requester_name: "Fictional Client",
    requester_email: "client@example.test",
    message: "A fictional classroom inquiry.",
  };
  for (const extra of [
    { requester_id: ownerB },
    { id: "20000000-0000-4000-8000-000000000099" },
    { created_at: "2026-11-30T12:00:00Z" },
  ]) {
    const response = await submitInquiry(new Request("http://localhost/api/inquiries", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer fictional-session",
      },
      body: JSON.stringify({ ...base, ...extra }),
    }));
    assert.equal(response.status, 400);
  }
});
