# Neighborhood Listing Platform

A CIS 3610 course project for fictional property listings, local sponsors, and
merchant services with appointment requests. Built with Next.js, TypeScript,
Tailwind CSS, Zod, and Supabase/PostgreSQL.

**[Live site](https://neighborhood-listing-platform-puce.vercel.app)** ·
**[Repository](https://github.com/byteboss22/neighborhood-listing-platform)** ·
**[AI collaboration log](docs/ai-log.md)**

All listing addresses, businesses, offers, and illustrations are fictional classroom
material. They do not advertise real rentals or services.

## Features and course progress

| Work | Features and evidence |
| --- | --- |
| Labs 1–2 | Responsive property cards, city/rent filters, expandable details, original SVG illustrations, and sponsor disclosure. [Lab 2 evidence](docs/testing-lab2.md). |
| Lab 3 | Strict runtime data contracts, exported JSON Schema, validated AI Studio output, and invalid-fixture tests. [Contract decision](docs/adr/001-data-contract.md), [generation provenance](docs/data-generation-notes.md). |
| Lab 4 | Simulated discovery, consent/invitation templates, personas, traceable backlog, acceptance criteria, and MVP planning. [Discovery package](docs/lab4/README.md), [project board](https://github.com/users/byteboss22/projects/2/views/1). No real outreach is claimed. |
| Midterm | Approved local services, authenticated provider submissions, and client appointment requests with PostgreSQL RLS. [Requirements](docs/requirements.md), [setup](docs/midterm-setup.md), [security audit](docs/security-audit.md). |
| Lab 5 | Persistent property/sponsor listings, authenticated draft creation, client inquiries, versioned migrations, and positive/negative authorization tests. [Implementation](docs/lab5/README.md), [ER diagram](docs/lab5/erd.md), [security matrix](docs/lab5/security-matrix.md). |
| Lab 6 — this branch, PR pending merge | Deterministic contextual sponsor selection, visible disclosure, house fallback, safe click redirects, minimal impression events, and a three-property demonstration. [PR #23](https://github.com/byteboss22/neighborhood-listing-platform/pull/23), [policy](docs/lab6/policy.md), [runbook](docs/lab6/integration.md). |

The homepage displays approved database listings. Earlier Lab 3 examples remain
available inside the collapsed **View sample data** section. Local services and
appointment requests are a separate section. Voice assistance is planned; a working
voice integration is not implemented.

## Local setup

Requires **Node.js 22.12 or later** and npm.

```bash
npm ci
npm run dev
```

Open the local URL printed by Next.js. The homepage is `src/app/page.tsx`.
Validated sample data and isolated tests work without Supabase credentials;
database-backed sections require the configuration below and report unavailable
when the database cannot be reached.

### Supabase configuration

If `.env.local` does not already exist, copy `.env.example` to `.env.local`.
Keep existing configuration when returning to an already configured checkout.
Fill in the values locally:

```dotenv
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_PROJECT_PUBLIC_KEY
```

These are the variable names consumed by the server client. Never commit actual
keys. `.env.local` is ignored. An optional `SUPABASE_SERVICE_ROLE_KEY` is reserved
for separately authorized trusted operator scripts; public, provider, owner and
client request handlers must not use it. Never give an elevated key a
`NEXT_PUBLIC_` prefix.

For a clean development database, follow the [Lab 5 setup](docs/lab5/setup.md)
and [Lab 6 runbook](docs/lab6/integration.md). Versioned SQL lives in
`supabase/migrations/`; fictional seed generators live in `scripts/`. The seed
commands generate SQL only, which must be reviewed before application. Do not
rerun migrations that create tables in an already populated database.

A separate development database is the documented setup. Eric applied the Lab 5/6
migrations and fictional fixtures to the existing shared class-project Supabase
environment; this deviation is recorded rather than presented as a clean hosted
rebuild. No database creation, migration or seeding happens automatically on deploy.

## Validation

```bash
npm test
npm run lint
npm run schema:check
npm run validate:data
npm run build
npm run test:ui:production
```

The production build includes TypeScript checking and generates route types.
Browser tests launch a local production server on port 3100 and mock external
HTTP; they do not prove hosted Supabase authorization or submit live bookings.

For focused checks and the Lab 6 deterministic demonstration:

```bash
npm run test:lab5
npm run test:lab6
npm run demo:lab6
npm run explain:lab6
```

The EXPLAIN command uses isolated PGlite, writes a query-plan evidence file, and
requires no hosted database credentials. Its small fictional dataset is not a
production performance benchmark.

### Recorded results — December 1, 2026

- **76 unit/database/API tests and 10 production-browser tests passed** on the
  refreshed Lab 6 implementation. Lint, build/TypeScript, schema consistency and
  fictional data validation also passed. [Execution record](docs/evidence/lab6/main-sync-2026-12-01.json).
- **13 live checks passed** using real anonymous Supabase access and local compiled
  routes: ZIP/radius/house outcomes, private-data denials, denied campaign writes,
  stored-destination redirects and impression handling.
  [Hosted check record](docs/evidence/lab6/hosted-verification-2026-12-01.json).
- Eric supplied the trusted SQL result confirming **one stored event after two
  submissions with the same event ID**. This confirmation is user-reported;
  anonymous users cannot read impression records.

The Lab 6 production UI smoke test and real authenticated-user hosted permission
checks remain pending. Historical evidence keeps its original date and scope.

## Sponsor-selection boundaries

Eligibility requires approved/active records, the requested placement, an active
campaign interval, and matching property ZIP or radius. Ties resolve by priority,
then ZIP match, then stable sponsor ID. The selector does not use viewer identity,
sensitive traits or individualized housing targeting. Geography in the nearby
example uses arbitrary fictional coordinates, not real ZIP centroids.

Every paid placement is disclosed. Clicks resolve a freshly validated stored
winning destination rather than accepting a caller-supplied URL. Impression
storage contains event ID, sponsor ID, placement, coarse page context and timestamp;
it does not store IP addresses or viewer identity. Anonymous reports can be
fabricated and are not billing or unique-visitor metrics. Hosting-provider logs
and retention need separate review. See the [Lab 6 security review](docs/lab6/security-audit.md).

## Contributors and provenance

- **Eric Juarez (`byteboss22`):** project integration, data contracts, services/booking,
  Lab 5 persistence/API work and verification, and solo Lab 6 implementation with
  documented AI assistance. Solo work is not a claimed instructor-approved pairing change.
- **Vanessa Palomera (`vp00-gtm`):** shared Lab 2 filters, sponsor banner and responsive
  integration, plus attributable Lab 4 work.
- **Grace Bernardo (`Gracie-B-code`):** Lab 3 peer review, Lab 4 contributions, and
  Lab 5 security tests/review. [PR #20](https://github.com/byteboss22/neighborhood-listing-platform/pull/20)
  preserves her original commits; [PR #21](https://github.com/byteboss22/neighborhood-listing-platform/pull/21)
  integrates Lab 5 into main.

The shared Lab 2 implementation was imported from Vanessa's main at `ab694d7`.
Both repositories' Git histories remain preserved. Original personal Lab 1
materials are archived under [docs/archive/eric-lab1](docs/archive/eric-lab1/README.md).
[Illustration sources](docs/image-sources.md), the [Lab 2 integration record](docs/integration-lab2.md),
and the [AI log](docs/ai-log.md) retain authorship and provenance. AI-assisted work
is identified in the evidence; no teammate review, role rotation or approval is invented.

## Release pipeline follow-up (this branch)

[Release-gate setup and audit runbook](docs/release/runbook.md) documents the CI
checks, read-only health/smoke contract, controlled failure evidence and staged
promotion/rollback controller. Deployment automation remains disabled pending a
separate Vercel test project and explicit GitHub/environment setup. Local/mock
results are not a claim that a hosted rollback or mandatory branch rule exists.
