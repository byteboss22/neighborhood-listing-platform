import { defineConfig } from "@playwright/test";
import production from "./playwright.production.config";

// Intentionally failing, isolated fixtures. Only release:rehearse invokes these.
export default defineConfig({
  ...production,
  testDir: "./scripts/release/negative-fixtures",
  testMatch: "**/*.spec.ts",
  reporter: "list",
});
