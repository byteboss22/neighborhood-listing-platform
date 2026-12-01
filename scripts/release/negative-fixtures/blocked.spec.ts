import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("intentional a11y violation blocks the axe gate", async ({ page }) => {
  test.skip(process.env.RELEASE_FAILURE_PROBE !== "a11y");
  await page.goto("/");
  await page.setContent('<html lang="en"><head><title>Failure fixture</title></head><body><main><button></button></main></body></html>');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

test("intentional failed booking blocks the core-flow gate", async ({ page }) => {
  test.skip(process.env.RELEASE_FAILURE_PROBE !== "flow");
  await page.route("**/api/services", route => route.fulfill({json:[{id:"20000000-0000-4000-8000-000000000002",title:"Fictional failure probe",hourly_rate:50,duration_minutes:30,coverage_radius_miles:5}]}));
  await page.route("**/api/bookings", route => route.fulfill({status:503,json:{error:"Service temporarily unavailable."}}));
  await page.goto("/");
  await page.getByRole("button", {name:"Book appointment for Fictional failure probe",exact:true}).click();
  const form=page.getByRole("form",{name:"Request appointment for Fictional failure probe"});
  await form.getByLabel("Your email").fill("resident@example.test");
  await form.getByLabel("Requested date").fill("2026-12-01");
  await form.getByLabel(/Appointment notes/).fill("Fictional controlled failure fixture");
  await form.getByRole("button",{name:"Request appointment",exact:true}).click();
  await expect(form.getByRole("status")).toContainText("Your request was received",{timeout:1000});
});
