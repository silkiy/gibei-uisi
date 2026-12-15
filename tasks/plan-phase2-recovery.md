# Phase 2 recovery follow-up

Scope: finish the approved asset safety work locally; no remote changes, service-role client, Phase 3, or public UI changes.

## Decisions

- A database-enforced path lifecycle, not another application recheck: each path belongs to one asset and can transition only from active to retired. Retired paths are never reused.
- Retired paths with no cleanup acknowledgement are a durable retry queue, written in the same transaction as the metadata change.
- Storage deletion requires retirement first. A restricted admin endpoint retries a bounded batch after a process restart. No public paths or keys are returned.
- Keep existing FK restrictions; do not promise an atomic transaction spanning PostgreSQL and Storage HTTP.

## Ordered tasks

1. [x] Real local Auth, Storage, RLS and current handler integration; 73 pgTAP assertions and eight integration scenarios passed.
2. [x] Restore global lint scope to maintained source; update cross-spawn and typescript-eslint within existing declared ranges; audit clean.
3. [x] Reproduce path-alias race; add lifecycle migration and database regressions; fresh local reset + **103/103 pgTAP** passed.
4. [x] Require retirement before cleanup; add bounded persistent retry endpoint and unit tests; **89/89 unit** passed.
5. [x] Real concurrent writes/path takeover, direct Storage protection, fresh-process recovery, actual HTTP admin cookies, 20 MiB upload/delete and quality gates verified; review/checklist updated.

User subsequently requested commits for merge review. Commit only this work, one file per commit; preserve unrelated `docs/panduan-memahami-project.md`. Do not merge main or apply remote migrations.

Checkpoint: do not close P2-CP until local verification and human review pass. Retry is explicitly triggered by an authenticated administrator, not a new background scheduler.
