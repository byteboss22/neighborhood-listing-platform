import { test } from "node:test";
import assert from "node:assert/strict";
import { sponsorSchema } from "../src/schemas/listing";
import { selectSponsor } from "../src/lib/selectSponsor";

test("audit: fictional HTTPS destination passes; executable scheme and raw IP fail", () => {
  const valid = { sponsor_id: "sponsor-a", business_name: "Sponsor A", website_url: "https://example.com" };
  assert.equal(sponsorSchema.safeParse(valid).success, true);
  for (const website_url of ["javascript:alert(1)", "http://example.com", "https://127.0.0.1", "http://"]) {
    const invalid = sponsorSchema.safeParse({ ...valid, website_url });
    assert.equal(invalid.success, false);
    if (!invalid.success) assert.deepEqual(invalid.error.issues[0].path, ["website_url"]);
  }
});

test("audit: tier/distance/impression-only data lacks the selector contract; normalized equal priorities use ID", () => {
  const context = { zip_code: "90032", placement: "property-card", now: "2026-12-01T00:00:00Z" };
  const supplied = [
    { sponsor: "A", tier: "Silver", distance: 0.4, impressions: 120, status: "Approved", dates: "Active" },
    { sponsor: "B", tier: "Gold", distance: 1.2, impressions: 45, status: "Approved", dates: "Active" },
    { sponsor: "C", tier: "Gold", distance: 0.8, impressions: 90, status: "Approved", dates: "Active" },
    { sponsor: "D", tier: "Platinum", distance: 0.2, impressions: 10, status: "Pending", dates: "Active" },
  ];
  assert.equal(selectSponsor(context, supplied).kind, "house");
  // Explicit illustrative assumptions, NOT a tier-to-priority mapping: approved
  // A/B/C share the property ZIP, placement, active interval and priority 1.
  const normalized = ["a", "b", "c"].map((id) => ({
    sponsor_id: `sponsor-${id}`, business_name: `Sponsor ${id.toUpperCase()}`,
    website_url: "https://example.com", status: "approved", active: true,
    placements: ["property-card"], starts_at: "2026-01-01T00:00:00Z", ends_at: "2027-01-01T00:00:00Z",
    priority: 1, zip_codes: ["90032"],
  }));
  const result = selectSponsor(context, normalized);
  assert.equal(result.kind, "sponsor");
  if (result.kind === "sponsor") assert.equal(result.sponsor_id, "sponsor-a");
  assert.deepEqual(selectSponsor(context, [...normalized].reverse()), result);
  // Production SQL excludes pending sponsors BEFORE constructing candidates.
  // Feeding an unsupported pending status directly to this strict boundary
  // rejects the entire batch rather than silently treating it as approved.
  assert.equal(selectSponsor(context, [...normalized, { ...normalized[0], sponsor_id: "sponsor-d", status: "pending" }]).kind, "house");
});
