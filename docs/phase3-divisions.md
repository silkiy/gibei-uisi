# P3-01 — Divisi

Implements only the first Phase 3 vertical slice, on
`feature/phase3-divisions`, based on merged Phase 2 (`b57d3ee`, PR #87).
This document records P3-01 only. The later completion of members, research and
documentation is tracked in `docs/phase3-completion.md`.

## Admin

Visit `/admin/divisi` after login with the existing active admin account.

- Create a division with name, description, existing icon, highlight, status and
  integer order. New entries default to draft; IDs are generated on the server.
- Edit a card and save. Only published records appear on the public page.
- Smaller order values appear first. Equal values use ID ordering. Reordering
  edits one record atomically; there is no multi-record swap operation.
- Delete requires explicit confirmation. Keyboard focus initially lands on
  **Batal**; cancellation returns focus to the delete trigger.
- A stale form cannot overwrite or delete a subsequently edited record:
  mutation filters include the original `updated_at`. Reload after a conflict.
- Errors use safe messages; successful writes invalidate `/` and `/admin/divisi`.
  A cache invalidation failure reports that the data was saved, not a false
  database failure encouraging duplicate submissions.

Each Server Action verifies current admin membership independently. Existing RLS
continues to enforce authorization for direct database requests. Unknown or
duplicate form keys, file-valued text, invalid icons/status/order, HTML markup and
control characters are rejected. IDs, ownership and timestamps are not editable.
Next's Server Action origin checks remain enabled; no allowed-origin override.
No new API endpoint, auth flow, dependency or database migration was introduced.

## Public data and fallback

The server queries Supabase using a fresh anonymous publishable-key client,
without admin cookies or persisted sessions, explicitly filtering published
records and ordering by `sort_order,id`. Its output contains only card fields.
The public section keeps its original classes, cards, grid, anchor, heading,
eyebrow and description. Highlight now follows the record, not a fixed name.

- Successful empty query: render zero cards, keeping the section heading.
  Unpublishing everything must not restore the static examples.
- Missing environment or unavailable/invalid source: use the original eight
  static examples, with Strategy highlighted. No fallback rows are mixed into
  successful query results. The fallback is not official replacement content.
- Public requests bypass the data cache and have a four-second database fetch
  timeout. `/` is request-rendered via Next's documented `connection()` API,
  so build does not fetch or freeze editorial content.

As with the approved unavailable-source policy, a database outage can show the
original examples rather than the last custom publication. There is no durable
last-known-publication cache in this slice.

## Verification

| Check | Result |
| --- | --- |
| Unit tests | 100/100 passed, including 11 new Divisi tests |
| Existing local pgTAP suites | 103/103 passed |
| Real local Auth/PostgREST | CRUD, stale edit/delete, publish/unpublish, order, projection and direct anonymous/non-admin write denial passed |
| Real browser, Next dev | Login, CRUD, validation, status/order/highlight, confirmation, responsive 320/640/1440px and zero axe violations passed |
| No-change / no-draft-leak | Original eight texts + Strategy highlight verified; exact section markup restored after CRUD; drafts excluded; successful empty query renders no fallback |
| Build | Passed with normal configuration and again with explicit local test configuration |
| Typecheck / lint / dependency audit | Passed |
| Production browser + full public regression | Passed; all 14 public viewport checks, keyboard/navigation/zoom/reduced-motion checks, zero axe violations, console errors, bad responses or external browser requests |
| Actual Server Action replay | Anonymous/non-admin payload replay denied; authenticated cross-origin replay rejected; no extra database writes |

The first dev browser run exceeded its navigation timeout during a cold protected
route compilation (~13 seconds); navigation timeout is now 60 seconds. The
deletion test now waits for the streamed React update to detach the card instead
of treating HTTP response arrival as completion. Neither fix bypasses assertions.

Local screenshots are in ignored `artifacts/divisions/`.
No remote database changes or `.env.local` edits were made.

## Rerun locally

Use only the approved disposable stack and the ignored local account fixture
described in `docs/phase2-recovery.md`:

```powershell
$env:LOCAL_SUPABASE_FIXTURE = (Resolve-Path '.tools/supabase-phase2-local/test-accounts-private.json').Path
node --test "tests/unit/*.test.ts"
node tests/integration/divisions.mjs
node tests/integration/divisions-browser.mjs
```

The browser script requires the app at `http://127.0.0.1:3101` and Playwright/axe
modules available normally or via `UI_PLAYWRIGHT_MODULE` / `UI_AXE_MODULE`.
Build **and** start production browser tests with the local Supabase URL/key
environment overrides; Next inlines `NEXT_PUBLIC_*` values during build.
Do not edit `.env.local` or point these tests at a hosted project.

Human review is still required. See `docs/phase3-completion.md` for the latest
P3-CP1/P3-CP2 status after the remaining sections were implemented.
