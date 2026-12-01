# Release gates and safe rehearsal

These changes add executable gates; they do not certify a completed production
release or an actual Vercel rollback. The controlled release workflow is disabled
unless repository variable `RELEASE_AUTOMATION_ENABLED` equals `true`, only runs
from main, and requires the `release-rehearsal` environment. Eric has no separate
test project yet and requested that deployment remain disabled.

## What runs without secrets

`.github/workflows/ci.yml` runs on pull requests/main pushes and can be called by
the controlled release workflow. It fails immediately on a failed step and keeps
redacted evidence artifacts for 14 days. It never changes a hosted database.

| Gate | Exact command / step | Required result |
| --- | --- | --- |
| 1 build | `npm run build` | Compilation, TypeScript and page generation exit 0 |
| 2 suite | `npm test` | Every assertion passes; no failed/cancelled tests |
| 3 schema | `npm run check:migrations`; **Fresh Supabase migrations** job | Isolated rebuild and a disposable actual local Supabase migration reset both succeed |
| 4 RLS | `npm run check:rls` | Allowed actions succeed, private actions deny or filter as specified; unexpected access fails assertions |
| 5 accessibility | `npm run check:a11y` after build | Zero axe violations in tested scopes; disclosure/keyboard assertions pass |
| 6 flow | `npm run check:flows` after build | Filters/details, listing state/retry and booking submission receipt checks pass |
| 7 smoke | `npm run release:smoke` | Read-only health/commit/public data/three fictional outcomes match, no redirects or skips |
| 8 rollback | `npm run release:rollout` | Stage/stable checks succeed; failed promotion/post-smoke attempts stable rollback, verifies recovery and still exits nonzero |

Browser requests are intercepted, and the core flow is the existing service booking
flow alongside property filters, not a newly implemented authenticated property
inquiry UI. Local PGlite Auth stubs are separate from the disposable Supabase job.
Axe is not a Lighthouse score or a full human usability/screen-reader study.

### Clean Supabase gate

The CI job pins Supabase CLI 3.5.0, creates an isolated directory in RUNNER_TEMP,
initializes it, copies the versioned migrations, starts a disposable Docker stack,
and runs `supabase db reset --no-seed --workdir <temporary-directory>`. In this
CLI version the target is local by default; no remote/project-link flag is used.
Cleanup stops only this job's stack. No Supabase account token or production key is
required. It does not seed the hosted class database. Docker must be running for
this job; local Docker was unavailable during initial implementation, so do not
claim a local real-Supabase rebuild until it actually executes successfully.

## Your GitHub setup — after review

1. Review the PR and its Actions runs. Require **Build tests RLS accessibility flows**
   and **Fresh Supabase migrations** in a main branch ruleset/branch-protection rule.
   Require a PR before merging. Review bypass permissions; a passing optional
   workflow is not mandatory protection.
2. Leave `RELEASE_AUTOMATION_ENABLED` unset (or `false`). This is the default now.
   Do not add Vercel tokens to `.env.example`, Git or a conversation.
3. Create a GitHub environment named `release-rehearsal`. Restrict it to main and
   add a required reviewer if your account/repository plan supports it. No release
   job should gain hosting credentials on a fork pull request.

## Separate Vercel test project — do this before enabling anything

1. Create a NEW Vercel project from this repository for release rehearsals. Do not
   reuse the existing live site's project ID. Configure the Next.js app and the
   existing public Supabase URL/key in Vercel secret/environment storage. Smoke
   tests only read the fictional class fixtures; no service-role key is needed.
2. Disable automatic Git production deployment for that test project before using
   staged promotion. Otherwise a Git deployment could publish outside this gate.
   Required GitHub checks alone do not stop an independent Vercel Git deployment.
3. Keep project/org IDs and production domain distinct from the live class site.
   Add these repository variables only after checking those IDs:
   `VERCEL_PROJECT_ID`, `VERCEL_ORG_ID`, `RELEASE_PRODUCTION_URL` (test project's
   production alias), and `RELEASE_GIT_AUTO_DEPLOY_DISABLED=true` (your setup
   acknowledgment, not an independently verified provider setting).
4. Store a least-privilege Vercel token only as environment secret `VERCEL_TOKEN`
   in `release-rehearsal`. The token must be able to operate that test project.
5. Bootstrap a known-good production-target deployment in that TEST project with
   this release code, `RELEASE_COMMIT_SHA=<full-tested-SHA>` as its runtime/build
   environment value, and metadata `releaseCommitSha=<same-SHA>`. Verify its
   immutable deployment URL and its production alias both pass `release:smoke`.
   Existing deployments without the health endpoint/metadata are NOT silently
   accepted as a rollback baseline. Record the immutable URL and evidence.
6. Only after the above and CI pass, explicitly set repository variable
   `RELEASE_AUTOMATION_ENABLED=true`. This turns on a manual **Controlled release
   rehearsal** workflow; it is not an automatic deployment on push.

An operator bootstrap command, for the separately linked TEST project only:

```bash
vercel deploy --prod --yes --meta releaseCommitSha=FULL_TESTED_SHA \
  --env RELEASE_COMMIT_SHA=FULL_TESTED_SHA \
  --build-env RELEASE_COMMIT_SHA=FULL_TESTED_SHA
```

Do not run that command against the current live class project. Never put a token
literal on a command line; use your authenticated local Vercel session or protected
CI secret configuration. The normal workflow passes its masked secret to a child
CLI process but does not archive CLI arguments/provider output.

## Promotion/rollback behavior

Dispatch **Controlled release rehearsal** on main with the known-good immutable
stable URL as its input. All secret-free CI gates rerun for that exact workflow
commit before the hosting environment job. The job stages a production-target
build using `vercel deploy --prod --skip-domain`, stamps the full commit in metadata
and the app environment, then checks via Vercel's API that candidate and stable
URLs are immutable READY production-target deployments of the configured project.

The controller checks the stable URL, current production alias and candidate URL
before promotion. It rejects SHA mismatch, missing health/fixtures, stale campaigns,
private fields or bad sponsor decisions. It promotes with `vercel promote` only
after those pass. A promotion exception is ambiguous, so it also triggers recovery.
If post-promotion smoke fails, `vercel rollback <stable-url>` is attempted, then the
production alias must return the stable SHA and pass smoke. A recovered failed
release still exits 1 (`RELEASE_FAILED_ROLLED_BACK`). Failed recovery exits 1
(`RELEASE_ROLLBACK_FAILED`) and requires operator intervention. Provider polling
has bounded retries; stdout evidence contains safe state codes, not tokens.

Only one release-rehearsal workflow runs at once, without cancellation. The test
project must also be protected from unrelated manual/Git deployments during the
rehearsal. Application rollback does NOT reverse SQL migrations. Schema changes
must remain compatible with the stable application; inspect them separately.
Vercel plan/previous-deployment constraints may limit rollback targets. Confirm
those in the separate test project before claiming a successful hosted rollback.

A rejected CANDIDATE is not promoted and does not need a routing rollback. The
mocked negative rehearsal exercises actual controller functions but is NOT an
end-to-end Vercel routing rehearsal. Do not inject a failure into the live site.

## Read-only smoke command

```bash
SMOKE_BASE_URL=https://YOUR_TEST_DEPLOYMENT.vercel.app \
SMOKE_EXPECTED_SHA=FULL_TESTED_40_CHARACTER_SHA npm run release:smoke
```

No database/service-role key is used by the runner. It checks `/api/health`, `/`,
`/api/listings`, and three property sponsor outcomes. It performs no writes or
bookings. `/api/health` uses bounded anonymous DB reads and returns only readiness
and commit identity; unhealthy configuration/schema returns safe 503.

## Failure evidence without a production outage

After build, run `npm run release:rehearse`. Each negative child command MUST fail
with its expected nonzero status AND its gate-specific diagnostic; an unexpected success fails the rehearsal itself. Logs go
into ignored `release-evidence/` and CI artifacts. The probes use temporary files,
PGlite, intercepted browser requests and a mocked hosting adapter:

- Type mismatch: actual TypeScript compiler exits 2. This is the compiler part of
  the build gate, not a fabricated failed Vercel/Next build.
- Unit assertion: Node exits 1 on a deliberately unequal assertion.
- Migration: isolated duplicate relation produces actual SQLSTATE 42P07.
- RLS: an isolated grant regression makes the expected-denial assertion fail.
- Accessibility: intentionally empty button yields an axe violation and fails.
- Flow: intercepted booking 503 prevents the expected receipt and fails.
- Smoke: injected 503 produces `SMOKE_HTTP_503` through the real smoke function.
- Rollback: injected post-promotion failure produces recovery states and
  `RELEASE_FAILED_ROLLED_BACK` through the real controller with mock provider calls.

These are labeled controlled fixtures, not historical production incidents. A real
hosting promotion/rollback and protected-main screenshot are separate required
account-side evidence. No instructor approval or full credit is claimed.

## Sources checked

- [Supabase CLI reference](https://supabase.com/docs/reference/cli/supabase-db-reset)
- [Vercel staged deployment options](https://vercel.com/docs/cli/deploy)
- [Vercel promotion](https://vercel.com/docs/cli/promote)
- [Vercel rollback and plan limits](https://vercel.com/docs/cli/rollback)
- [GitHub deployment environments](https://docs.github.com/en/actions/concepts/workflows-and-actions/deployment-environments)

## Initial execution evidence

[Local validation](../evidence/release/local-validation.json) records 81 passing
automated tests, 10 passing compiled browser tests, four focused accessibility
tests, three core-flow tests, lint/build, workflow syntax lint and a zero-pattern
credential/history/browser scan. The read-only smoke passed against a local
compiled server using real anonymous Supabase reads (five properties and all three
expected sponsor outcomes); its runtime commit marker is a local test reference,
not a claim about a deployed production SHA.

[Controlled failure results](../evidence/release/failure-rehearsal.json) and the
`blocked-*.txt` transcripts show actual deliberate local failures and mock recovery.
The repository version retains redacted source paths. No actual hosting rollback,
mandatory GitHub ruleset or fresh local Supabase stack pass is claimed by this
initial evidence. Fresh-stack CI results must be checked independently.

The first [GitHub run](https://github.com/byteboss22/neighborhood-listing-platform/actions/runs/46721030100)
completed the **Fresh Supabase migrations** job successfully against commit
3906edb, independently of local PGlite evidence. This does not apply migrations to
the class database. Its Node-20 action-runtime deprecation notice prompted updating
the action pins to verified official v7 releases that use Node 24; latest-head CI
must be checked again after that workflow update. Application checks still use
Node 22, matching the documented supported version.

The complete supported-action CI run [46721601979](https://github.com/byteboss22/neighborhood-listing-platform/actions/runs/46721601979)
passed both jobs at head 0f9c182. [Receipt](../evidence/release/ci-verified-2026-12-01.json).
Subsequent rehearsal hardening requires the expected diagnostic as well as the
expected nonzero exit, so unrelated tool/startup failures cannot count as verified
gate denials. Latest-head status remains visible in the PR.
