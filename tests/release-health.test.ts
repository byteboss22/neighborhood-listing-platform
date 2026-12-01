import { test } from "node:test";
import assert from "node:assert/strict";
import { GET } from "../src/app/api/health/route";

test("release health checks anonymous schema readiness, commit identity and safe failures", async () => {
  const originalFetch = globalThis.fetch;
  const saved = { ...process.env };
  process.env.SUPABASE_URL = "https://fictional-project.supabase.co";
  process.env.SUPABASE_ANON_KEY = "fictional-public-key";
  process.env.RELEASE_COMMIT_SHA = "a".repeat(40);
  let broken = false;
  let calls = 0;
  globalThis.fetch = async (input, init) => {
    calls++;
    const req = new Request(input, init);
    assert.equal(req.headers.get("apikey"), "fictional-public-key");
    return new Response(JSON.stringify(broken ? { code: "XX000", message: "PRIVATE DETAIL" } : []), {
      status: broken ? 500 : 200, headers: { "Content-Type": "application/json" },
    });
  };
  try {
    const ok = await GET();
    assert.equal(ok.status, 200);
    assert.equal(ok.headers.get("cache-control"), "no-store");
    assert.deepEqual(await ok.json(), { status: "ok", commit: "a".repeat(40) });
    assert.equal(calls, 4);
    broken = true;
    const unavailable = await GET();
    assert.equal(unavailable.status, 503);
    assert.deepEqual(await unavailable.json(), { status: "unavailable", commit: "a".repeat(40) });
  } finally {
    globalThis.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
    Object.assign(process.env, saved);
  }
});
