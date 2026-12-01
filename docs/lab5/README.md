# Lab 5 — local implementation and paired review

Status November 23, 2026: Eric/Codex-assisted local implementation, recorded in
Git history and published on lab5/database; not applied to a live project. Grace's code contribution is retained in the integration history; hosted checks remain pending.
Branch lab5/database starts at main 7a5dc1c. Existing feature/database at Lab 2 and
all baseline branches stay unchanged; confirm literal branch-name grading if needed.

## Deliverables

| Deliverable | Actual files/status |
| --- | --- |
| Configuration hygiene | .env.example contains blank values; .env.local ignored; no new credentials copied |
| ER diagram | [ERD](erd.md) |
| Additive migration | supabase/migrations/20261123000000_lab5_listing_persistence.sql; existing profiles and midterm migration preserved |
| Fictional seed | scripts/seed-lab5.mjs generates SQL only; no live execution |
| Default-deny RLS | Four new tables enabled, narrow column grants, existing profile protection retained |
| Server-only client | Existing src/lib/supabaseServer.ts reused; owner/client routes use user session, never service role |
| Runtime/API contract | src/schemas/listingPersistence.ts; src/app/api/listings/route.ts; src/app/api/inquiries/route.ts |
| UI | src/components/LiveListings.tsx adds live loading/empty/error/retry; sample properties and midterm services retained |
| Baseline checks | tests/lab5-baseline.test.ts, tests/lab5-api.test.ts, tests/lab5-listings.spec.ts; see [actual local validation](../evidence/lab5/local-validation.json) |
| AI provenance | [Studio 01](ai-studio-review.md), [Studio 02](ai-studio-review-02.md), [Gemini dispositions](gemini-disposition.md); raw responses unchanged |
| Paired work | [Grace's actual scoped review](team/grace-review.md), [Eric/Codex verification](team/integration-verification.md); personal sign-off not inferred |

[Setup and safe manual steps](setup.md), [original design and current decisions](design.md),
[planned security matrix](security-matrix.md), [prepared/actual AI workflow](ai-prompts.md).

## Still required

- Grace may record her own acceptance/reflection; her actual test commits are
  retained. No unperformed driver/navigator rotation is claimed.
- Owner applies migrations and fictional seed only to a dedicated development
  Supabase project and records real Auth/denial evidence; no production changes.
- Review bounded secret/history scan and full diff before publishing a starter/PR.
- Push only when authorized, then Grace can fetch the committed starter. No PR URL, new hosted
  demonstration, instructor approval or final completion is invented.
- Canvas: repository, relevant lab PR, applicable demo, test/AI-log evidence and
  each student's individual contribution. Supplemental Vanessa work does not
  silently replace her separately assigned pair; clarify that with the instructor.

## Main synchronization — November 25, 2026

Merged main a2af796 (completed Lab 4) into lab5/database using a merge commit.
README and AI-journal append conflicts were resolved by retaining both complete
lab additions. Application, schema, migrations and tests remain unchanged from
the Lab 5 starter. Grace should branch from the latest origin/lab5/database,
not from main or from an old local snapshot. Her reserved files remain uncreated.

## Contribution integration — December 1, 2026

Preserved Grace's two original commits and independently verified her test
expansion. A new forward migration removes the unused public created_at grants;
tests load the full Lab 5 sequence without weakening her assertions. The root
manifest is unchanged; a compatible transitive cross-spawn security update is
locked. See [technical verification](team/integration-verification.md) for exact
attribution and [current results](../evidence/lab5/integration/validation.json).
No new personal statement/approval is written under Grace's name.
