# P3-01 — Divisi

Scope: one vertical slice before P3-02. Preserve public markup, headings and all
other sections. No remote writes, `.env.local` edits or unrelated documentation.
Work on `feature/phase3-divisions`, based on merged Phase 2 `b57d3ee`.

## Acceptance and slices

1. [x] Strict division validation, safe projections, published ordering and
   authenticated create/edit/delete. Server-generated IDs, database timestamps,
   conditional edit/delete to reject stale forms. Unit tests first.
2. [x] Admin list/forms using existing shell and Server Actions; pending, safe
   errors, success, labels and explicit deletion confirmation. Set `sort_order`
   per row (one atomic write), then order by `sort_order,id`; no multirow swaps.
3. [x] Public anonymous published-only read, safe projection, unchanged cards.
   Reachable empty means empty, including all-draft/unpublished state. Missing or
   unavailable source uses original static examples; never mix fallback rows
   into a successful query. No user cookies in public reads.
4. [x] Real local Auth/RLS + admin browser CRUD/status/order/confirmation,
   rendering/no-change and public regression; lint/typecheck/build/unit tests.
5. [x] Update checklist with actual evidence; leave human review and later
   Phase 3 slices open. One file per commit if committing.

## Sources

- Existing schema/RLS: `20261205000000_admin_dashboard.sql`.
- Next 16.4.6 local guides: `01-app/02-guides/forms.md`,
  `01-app/02-guides/data-security.md`.
- Existing public cards and `seedDivisions` define the no-change baseline.

No automatic seed, remote deployment or asset changes are part of this slice.

## Evidence

- RED: new unit tests failed because the division module did not exist.
- GREEN: 100/100 total unit tests, including 11 division tests.
- Real local Auth/PostgREST integration passed; existing pgTAP 103/103 passed.
- Browser test passed on dev and production; actual production action replay
  rejects anonymous/non-admin and cross-origin requests without writing.
- Production public regression, build, typecheck, lint and audit passed.
- Details and rerun commands: `docs/phase3-divisions.md`.

Each numbered increment above is a small task of at most five implementation/test
files; P3-01 is the aggregate vertical slice. Human review is still open.
