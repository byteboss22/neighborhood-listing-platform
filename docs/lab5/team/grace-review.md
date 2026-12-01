# Lab 5 security review — Grace's scoped draft

Status: AI-assisted review and test work prepared for Grace's inspection. This
file does not claim that Grace has reviewed, accepted, or approved the findings.

## Scope and attribution

Reviewed the Canvas Lab 5 checklist, `AGENTS.md`, `docs/lab5/README.md`,
`docs/lab5/team/grace-handoff.md`, the additive Lab 5 migration, the listings
and inquiries route handlers, and the retained Studio/Gemini review and
disposition. Work is limited to this review, `tests/lab5-grace-security.test.ts`,
and redacted local check outputs under `docs/evidence/lab5/grace/`.

The migration, routes, Eric's baseline tests, source model outputs, and shared AI
log were not changed. All database fixtures are fictional and run in PGlite;
the route payload checks do not contact Supabase.

## Finding requiring teammate decision

The migration grants `SELECT` on `created_at` for both `properties` and
`sponsors` to `anon` and `authenticated`. A focused PGlite check confirms all
four combinations can select that timestamp on approved rows. The public
`/api/listings` route omits it, but direct Supabase REST/table access is not
limited to that route's projection.

This conflicts with the Grace handoff's requested timestamp-denial case. The
test `public listing grants do not expose creation timestamps directly`
intentionally remains failing and records the observed actors. Proposed
resolution: if creation timestamps are meant to be private, remove `created_at`
from both public column grants and keep the test; if they are intentionally
public, document that exception in the security matrix and adjust the test
expectation. No migration or route fix was applied in this review branch.

## What the passing checks establish

- The original `profiles`, `service_categories`, `services`,
  `service_category_mappings`, and `bookings` columns, constraints, table and
  column grants, RLS flags, and policies compare equal before and after the
  Lab 5 migration in a clean PGlite rebuild.
- Owner A cannot read or change another owner's draft property or sponsor,
  spoof ownership on insert, mutate IDs/timestamps, or self-approve/activate.
  Pending property/sponsor edits and deletes follow the prepared boundary;
  approved and suspended rows are not owner-editable.
- Sponsor links require an owned unapproved property and an approved active
  sponsor. Other owners cannot add/delete links; hidden parents hide links.
  Deleting an unapproved property cascades its link; deleting an inquiry's
  property is restricted (PGlite reports SQLSTATE `23001`).
- Client inquiry insert is bound to the authenticated client ID and an approved
  property. Forged requester IDs, draft targets, caller-supplied inquiry IDs,
  and caller-supplied creation timestamps are denied. Clients and ordinary
  admin-profile users cannot read inquiries; the property's owner sees only
  their own and `service_role` has trusted oversight in this local fixture.
- Owner, approval, and `updated_at` columns are not selectable by anon or
  authenticated users. The separate failing test identifies the remaining
  `created_at` exception.
- HTTP inquiry payloads with `requester_id`, `id`, or `created_at` are rejected
  before any database access.

The pending-edit and suspended-row boundaries are the repository's chosen
design, not an instructor ruling. Trusted `approved_by` completeness, inquiry
retention, and hosted Auth-session behavior remain separate decisions/checks.

## Prior AI advice disposition

- The earlier protected-column concern is covered by tests: `owner_id`,
  `approved_at`, `approved_by`, and `updated_at` are denied for both public
  roles on properties and sponsors.
- Gemini's ordinary-client `created_at` INSERT concern is not reproduced:
  restricted column grants reject explicit creation-time writes. The distinct
  direct-SELECT exposure is reproduced and left as a failing test.
- `approved_by` consistency for trusted operator transitions is a useful audit
  invariant, but the prepared review classified it as an unprescribed design
  choice. This test contribution checks that clients cannot set it; it does not
  impose a new operator rule.
- The signed-in client inquiry policy and no-public-inquiry-read behavior are
  consistent with the prepared design and are tested locally. No claim is made
  that an instructor approved that product choice.

## Actual local checks

Node `v24.21.0` satisfies the repository's `>=22.12.0` requirement. `npm ci`
completed and installed 380 packages; npm reported seven moderate development
dependency advisories. No dependency manifest or lockfile was changed.

| Command | Result |
| --- | --- |
| `node --conditions=react-server --import tsx --test tests/lab5-grace-security.test.ts` | 5 tests: 4 passed, 1 failed on the `created_at` exposure above. |
| `npm test` | 50 tests: 49 passed, 1 failed on the same exposure; the pre-existing regression tests passed. |
| `npm run lint` | Passed. |
| `node_modules/.bin/tsc --noEmit` | Failed only at existing `src/app/layout.tsx:20` (`LayoutProps` not found); the new test file has no remaining TypeScript errors. |
| `git diff --cached --check` | Passed after staging only the six scoped files. |

PowerShell blocked the `npm.ps1` shim, so the npm scripts were run through
`npm.cmd`. Full redacted outputs are in `docs/evidence/lab5/grace/`.

No live or hosted Supabase session tests were run. The PGlite and mocked-route
results are not hosted evidence; hosted denial evidence remains pending a
dedicated development project and real ordinary-user Auth sessions. No
production database or credential was used.

## Remaining manual work

1. Grace inspects the tests and this review, then edits or accepts the findings
   in her own words before claiming personal review/approval.
2. Eric and Grace decide whether `created_at` is intentionally public. If not,
   coordinate a migration-grant correction and rerun the failing test; this
   branch intentionally does not modify the migration.
3. If hosted evidence is required, use an isolated development Supabase project
   and real test Auth sessions; retain only redacted outputs.
4. Commit `ac115e3` was created with the configured Git identity (author name
   matches Grace) and pushed to `lab5/grace-security-review`. The compare page
   has the correct base (`lab5/database`) and compare branch, but no PR was
   created because the browser is signed out and no authenticated GitHub CLI is
   installed. Once signed in, create the PR from
   <https://github.com/byteboss22/neighborhood-listing-platform/compare/lab5/database...lab5/grace-security-review>.
   Include the failing timestamp test and proposed grant decision; do not merge
   to `main` or apply changes to production.

## AI assistance record

An AI assistant inspected the source documents and implementation, designed and
implemented the scoped test expansion, ran local checks, and drafted this
review. Grace's independent inspection, decision, and sign-off are still
pending; this record does not attribute those actions to her.
