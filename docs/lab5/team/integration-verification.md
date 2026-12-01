# Eric/Codex technical verification of Grace's Lab 5 contribution

December 1, 2026. Eric explicitly authorized bringing Grace's work into the shared
repository with preserved attribution and performing technical verification.
This is not Grace's independent inspection, personal agreement or signature.

## Actual contribution and authorship

Grace's intended contribution was already pushed to this repository's
lab5/grace-security-review, not the older standalone-repository URL in her email.
Original commits (preserved without author rewriting, squashing or cherry-picking):

- ac115e3e2921e5f8bd3a989566aedafd1f5d491a — scoped security tests/review/evidence.
- 5b8bdc455569e65d4daee350bb194445b3313c21 — publication-status record.

GitHub links both to Gracie-B-code and preserves her declared Copilot coauthor.
The new integration branch starts at that exact head and adds Eric/byteboss22's
follow-up commit. Its PR targets lab5/database, not main. A PR created by Eric
is not misrepresented as a PR opened or approved personally by Grace.

## Finding and correction

Independent execution reproduced 4/5 focused passes and 49/50 full passes. The
failing case found direct created_at SELECT on approved properties/sponsors for
both anon and authenticated. The API already excluded this unused field. It is
a least-privilege/handoff mismatch, not a demonstrated owner-ID or role escalation.

The new forward migration 20261201000000_lab5_private_creation_times.sql revokes
only those public column grants. Historical midterm/Lab 5 migrations are unchanged;
trusted operator privileges, schemas and existing RLS remain intact. The test
assertions are unchanged. Eric/Codex added a shared test migration loader so the
fixtures apply both the original Lab 5 migration and its versioned correction.
Grace's original tests remain visible verbatim in her original commits.

Grace's own review file and original outputs are unchanged. They accurately
record the earlier failure and the fact her own inspection was not yet recorded.
This separate record supplies technical verification without signing for her.

## Dependency advisory discovered during verification

A fresh install reported a new critical cross-spawn Windows batch-argument
advisory, GHSA-ghv9-86vm-4v8m, published after the earlier lab check. It is a
transitive development dependency through ESLint. The official advisory identifies
7.1.0 as patched: https://github.com/advisories/GHSA-ghv9-86vm-4v8m

Updated only the compatible locked cross-spawn 7.x dependency to 7.1.2 (the first patched version is 7.1.0). No root
manifest, framework version, broad audit fix or force upgrade was required.
Seven moderate development-tool advisories remain; current audit counts are in
integration evidence. No runtime vulnerability or exploitation is inferred.

## Verification scope and remaining manual work

Actual redacted before/after results are in docs/evidence/lab5/integration/.
Checks distinguish isolated PostgreSQL, mocked routes/browser and a compiled local
production server; no hosted Supabase audit is claimed. No actual credentials,
production data, collaborator invitation, external email or deployment was used.

Grace still owns any personal acceptance or reflection. Technical reruns can be
performed on her contribution without inventing that acceptance. Before final
Lab 5 submission/main integration, apply to a dedicated development project with
owner access and record real allowed/denied Auth operations. Then reconcile Lab 6's
prerequisite and record the final PR/contribution links. No main merge authorized
merely by this shared-branch integration.
