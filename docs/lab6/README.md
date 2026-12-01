# Lab 6 — contextual sponsor matching, local integration

Status December 1, 2026: existing Lab 6 implementation is being refreshed against
reviewed main 601fbc3, including Grace's Lab 5 tests, the privacy correction,
dependency fix and collapsed sample listing display. Current validation is recorded
separately below; the older evidence remains a historical snapshot.

Eric reconfirmed solo completion because his assigned partner is unavailable.
Original pair requirements remain disclosed in [his work plan](team-handoff.md).
Branch feature/sponsor-matching retains its existing commits and review provenance;
main and preservation branches are not changed by this synchronization.

## Implemented files

| Requirement | Implementation/evidence |
| --- | --- |
| Strict eligibility, pure deterministic selector | src/schemas/sponsorSelection.ts; src/lib/selectSponsor.ts; [policy](policy.md) |
| Public eligible query with least privilege | supabase/migrations/20261125000000_lab6_sponsor_matching.sql; src/lib/sponsorRepository.ts |
| ZIP/radius/house outcomes | Fictional fixture/demo script; /sponsor-demo with existing fictional property cards |
| Visible Sponsored disclosure/fallback | src/components/SponsorPlacement.tsx; card/detail integration |
| Minimal no-IP impression | /api/sponsor-impressions; narrow default-deny database insertion capability |
| Approved-record safe redirect | /api/sponsor-click; current stored winner, fixed validated destination |
| Adversarial reviews and actual decisions | [Gemini](gemini-review.md), [ChatGPT](chatgpt-review.md), raw evidence and submitted prompts |
| SQL query plan | [Actual isolated EXPLAIN](../evidence/lab6/query-plan.json), scripts/explain-lab6.ts |
| Reproducible dev setup and security limits | [Integration runbook](integration.md), SQL-only fictional seed generator |

The initial 48/55/61-test reports are historical snapshots. [Current integration
evidence](../evidence/lab6/integration/validation.json): 71 unit/database/API tests,
10 compiled production-browser tests, lint and build pass. Actual local EXPLAIN
is retained. Initial type/script/lint/browser failures and fixes are documented.
[Security audit](security-audit.md) distinguishes isolated/mocked checks from live evidence.

## Still required for final submission

- Review the completed local implementation/evidence and retained limitations.
- Reviewed Lab 5 fixes and Grace’s original contribution are now included from main.
- Live anonymous Supabase and local compiled route checks are now recorded below;
  deployed UI smoke and authenticated hosted checks remain pending.
- Final source/diff/credential review, authorized commit/push/PR and Canvas links.
- Instructor clarification if solo work needs approval under the assigned pair.
  No fake teammate work or role rotation is claimed.

No env is needed for isolated tests/demo/EXPLAIN. Real UI data requires the
separately configured development project; no sample fallback hides an outage.
Campaign activation and public property geography are trusted operator data,
not owner-submitted paid claims. No real geographic dataset is represented.

## December 1 refresh verification

[Current main-sync evidence](../evidence/lab6/main-sync-2026-12-01.json):
76 unit/database/API tests and 10 production-browser tests passed; lint, production
build with TypeScript, schema consistency and fixture validation passed. The
selector demo again produced ZIP/radius/house outcomes and actual isolated SQL
EXPLAIN was refreshed with all four migrations. No hosted Lab 6 result is claimed.

## Hosted checks — December 1

Eric reported applying the Lab 6 migration and fictional campaign seed to the
existing shared class-project Supabase environment (rather than a separate dev
project). Codex observed 13 passing checks against real anonymous Supabase access
and local compiled routes: expected ZIP/radius/house results, private-column and
impression-read denials, denied campaign writes, safe stored redirect and rejected
caller destination, rejected nonwinning impression, and accepted impression/retry.
No elevated key was used. Authenticated-user hosted checks and deployed Lab 6 UI
are not claimed. Eric supplied the trusted SQL result showing one stored row for the repeated
event (user-reported confirmation). [Redacted evidence](../evidence/lab6/hosted-verification-2026-12-01.json).
