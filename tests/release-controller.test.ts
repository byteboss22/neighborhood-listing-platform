import { test } from "node:test";
import assert from "node:assert/strict";
import seed from "../data/generated/ai-studio-attempt-01.json";
import { smoke, baseUrl } from "../scripts/release/smoke.mjs";
import { rollout } from "../scripts/release/rollout.mjs";

const sha = "a".repeat(40);
const listings = { properties: seed.properties.map(({ address, local_sponsors, ...p }) => { void local_sponsors; return { ...p, ...address }; }), sponsors: seed.sponsors, relationships: [] };
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
function fixture(path: string): Response {
  if (path === "/api/health") return response({ status: "ok", commit: sha });
  if (path === "/") return new Response("<main>Fictional listings</main>", { headers: { "Content-Type": "text/html" } });
  if (path === "/api/listings") return response(listings);
  if (path.includes("cedar-garden-townhouse")) return response({ kind: "house", message: "Explore fictional listings and neighborhood information." });
  const maple = path.includes("maple-court-apartment");
  return response({ kind: "sponsor", business_name: "Fictional Sponsor", sponsor_id: maple ? "example-maintenance" : "example-gardens", matched_by: maple ? "zip" : "radius", disclosure: "Sponsored" });
}

test("read-only smoke checks SHA, status, public contract, references and deterministic fixtures", async () => {
  const calls: string[] = [];
  const fetcher: typeof fetch = async (input) => { const url=String(input); calls.push(url); return fixture(url.replace("https://fixture.vercel.app", "")); };
  assert.equal((await smoke({ url: "https://fixture.vercel.app", expectedCommit: sha, fetcher })).status, "passed");
  assert.equal(calls.length, 6);
  for (const [path, bad] of [
    ["/api/health", () => response({ status: "ok", commit: "b".repeat(40) })],
    ["/api/listings", () => response({ ...listings, properties: [{ ...listings.properties[0], owner_id: "private" }] })],
    ["/api/listings", () => response({ ...listings, relationships: [{ property_id: "missing", sponsor_id: "example-gardens" }] })],
    ["/api/health", () => response({}, 503)],
  ] as const) {
    await assert.rejects(smoke({ url: "https://fixture.vercel.app", expectedCommit: sha, fetcher: async (url) => {
      const actual = String(url).replace("https://fixture.vercel.app", ""); return actual === path ? bad() : fixture(actual);
    } }));
  }
  for (const url of ["http://example.com", "https://user:secret@example.com", "https://example.com/path"]) assert.throws(() => baseUrl(url));
});

test("release controller never promotes a failed candidate and restores stable routing after failed promotion/smoke", async () => {
  const stable = { url: "https://old.vercel.app", commit: "a".repeat(40) };
  const candidate = { url: "https://new.vercel.app", commit: "b".repeat(40) };
  for (const failure of ["none", "candidate", "post", "promote", "rollback", "recovery"]) {
    const actions: string[] = [];
    let promoted = false;
    let recovered = false;
    const run = rollout({ stable, candidate, production: "https://production.vercel.app",
      verify: async (url: string, commit: string) => {
        actions.push(`verify:${url}:${commit}`);
        if (failure === "candidate" && url === candidate.url) throw new Error("fixture candidate failure");
        if (["post", "rollback", "recovery"].includes(failure) && promoted && !recovered) throw new Error("fixture production failure");
        if (failure === "recovery" && recovered) throw new Error("fixture failed recovery");
      },
      promote: async () => { promoted = true; actions.push("promote"); if (failure === "promote") throw new Error("fixture ambiguous promotion"); },
      rollback: async () => { actions.push("rollback"); if (failure === "rollback") throw new Error("fixture rollback failed"); recovered = true; },
      record: (code: string) => actions.push(code),
    });
    if (failure === "none") { await run; assert.ok(actions.includes("RELEASE_PASSED")); assert.ok(!actions.includes("rollback")); }
    else { await assert.rejects(run); assert.equal(actions.includes("promote"), failure !== "candidate"); assert.equal(actions.includes("rollback"), failure !== "candidate"); }
    if (["post", "promote"].includes(failure)) assert.ok(actions.includes("ROLLBACK_RECOVERY_VERIFIED"));
    if (["rollback", "recovery"].includes(failure)) assert.ok(actions.includes("ROLLBACK_RECOVERY_FAILED"));
  }
});
