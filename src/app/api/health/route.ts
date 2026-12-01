import { supabaseServer } from "@/lib/supabaseServer";
import { json } from "@/lib/apiResponse";

export async function GET() {
  const commit = process.env.RELEASE_COMMIT_SHA ?? process.env.VERCEL_GIT_COMMIT_SHA ?? "unknown";
  try {
    // Readiness, not just process liveness: require the public listing/service
    // schema and Lab 6 RPC. Use anonymous permissions and bounded read-only calls.
    const db = supabaseServer();
    const timeout = AbortSignal.timeout(5000);
    const checks = await Promise.all([
      db.from("properties").select("property_id").limit(1).abortSignal(timeout),
      db.from("sponsors").select("sponsor_id").limit(1).abortSignal(timeout),
      db.from("services").select("id").limit(1).abortSignal(timeout),
      db.rpc("lab6_candidates_for_property", { target_property_id: "release-health-probe", target_placement: "property-card" }).select("sponsor_id").limit(1).abortSignal(timeout),
    ]);
    if (checks.some((result) => result.error)) throw new Error("Readiness failed");
    return json({ status: "ok", commit });
  } catch {
    return json({ status: "unavailable", commit }, 503);
  }
}
