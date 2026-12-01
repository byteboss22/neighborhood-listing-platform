import { readFile } from "node:fs/promises";
import type { PGlite } from "@electric-sql/pglite";

/** Midterm/Auth bootstrap is supplied by each isolated fixture before this call. */
export async function applyLab5Migrations(db: PGlite) {
  for (const file of [
    "20261123000000_lab5_listing_persistence.sql",
    "20261201000000_lab5_private_creation_times.sql",
  ]) {
    await db.exec(await readFile(`supabase/migrations/${file}`, "utf8"));
  }
}
