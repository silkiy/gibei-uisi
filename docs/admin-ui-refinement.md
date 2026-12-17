# Admin workspace refinement

## Intent and scope

Requested after the Phase 3 manual review: the admin was too plain and the
selected menu label disappeared. This is an **Operate** surface: make the four
editorial tasks easier to scan and use, not an analytics or marketing dashboard.

Applied the installed anti-slop frontend guidance and Impeccable's scoped
refinement/craft guidance. The current implementation, not legacy Payload design
notes in `docs/DESIGN.md`, is the visual authority. Existing fonts and GIBEI blue
are retained. No new dependency, animation, fabricated metric or decorative image.

## Changes

- Protected admin shell uses a desktop navigation rail and a compact two-column
  mobile menu in normal document flow. No hidden drawer or focus trap.
- Active navigation has an explicit dark-blue foreground on a light-blue tint.
  The old public `a { color: inherit }` reset overrode Tailwind's layered
  `text-white`, producing equal dark foreground/background colors. Scoped admin
  CSS fixes that cascade without altering public styles.
- Clearer heading, input, error/success, button, focus and spacing hierarchy.
  Overview links describe the real four sections; no invented activity or counts.
- Add/edit forms use native `details`/`summary`. Record summaries expose the real
  Draft/Published state and order. The controls remain mounted, so closing and
  reopening an editor does not discard unsaved values.
- Existing Server Actions, validation, failed-form preservation, pending states,
  stale-write checks, destructive confirmations, asset behavior and RLS remain.
- All CSS is rooted under `.admin-workspace` or admin-specific class names.
  Public source, database schema, `.env.local` and existing user work are untouched.

## Verification

The new `tests/integration/admin-ui.mjs` first failed on the previous UI because
the selected menu foreground equalled its background. A second red check proved
the previous UI lacked collapsed record editors.

- 114 unit tests and lint passed.
- Production build and typecheck passed in an isolated source copy with local
  Supabase overrides, so the user's port-3000 dev server and generated files
  were not interrupted. Next emitted a workspace-root warning for the nested
  source copy; no application configuration was changed to hide it.
- New browser checks: all four menu routes, active link/focus, retained unsaved
  values after closing/reopening, 320/640/1440px reflow, expanded/collapsed axe.
  Initial dev verification passed; final production run recorded below.
- Existing integration tests now open the native summary controls before editing.
  All previous validation/CRUD/asset/authorization/CSRF assertions remain.

Final production verification:

- Four-section navigation/contrast/reflow and expanded/collapsed axe: passed.
- All seven Phase 3 review regressions: passed.
- Divisi and all three editorial browser CRUD/status/order/assets/confirmation
  suites, actual anonymous/non-admin/cross-origin Server Action rejection,
  no-change/no-draft-leak/intentional-empty checks: passed.
- Full public homepage responsive/keyboard/axe regression: passed.
- 103/103 local SQL assertions: passed; audit: no known vulnerabilities.

The first Divisi browser run exposed a test timing gap: after creation it waited
for the new record but did not open that newly rendered record's editor. Both
browser suites now explicitly open it through its summary after it appears.
The rerun passed; no application behavior or existing assertion was weakened.

Local baseline restored: 8/4/3/2 published records, zero assets and zero unfinished
retired cleanup jobs. `.env.local` hash is unchanged. Only the owned port-3102
production verification server was stopped.
Manual approval: **pending**. Phase 4 is not marked complete.

## Phase 1–3 integration re-audit (2026-12-17)

Rechecked at the user's request after the UI revision. Hash comparisons confirmed
all five changed admin source files match both the port-3101 reviewer app and the
already-built isolated production app. The audit used that matching production
build on port 3102; it did not rebuild or interfere with the user's port 3000.

| Phase | Connection to the revised UI | Fresh result |
| --- | --- | --- |
| 1: foundation | Browser admin login, authenticated reload/session, four navigation routes, logout | Passed |
| 1: authorization | Anonymous and actual non-admin browser login/routes rejected; actual Server Action replay rejects anonymous/non-admin/cross-origin | Passed |
| 1: schema/RLS | One active admin, published-only reads, negative/positive SQL assertions | 103/103 total SQL assertions passed |
| 2: assets | Member photo, research file/cover, documentation image upload/replace/detach through expanded editors; PDF bytes served after replacement | Passed |
| 2: lifecycle | Direct active deletion/path takeover denied, concurrent replacements, persistent failure recovery in a new Node process, real HTTP cleanup + 20 MiB PDF-signature fixture | Passed |
| 3: four sections | Real CRUD, ordering, draft/publish/unpublish, stale guards, safe projections and public revalidation | Passed |
| Revised presentation | Menu contrast/focus, closed/open editor axe, retained unsaved values, 320/640/1440px | Passed |
| Previous review fixes | Failed-form preservation, superseded asset callbacks and long public text | All seven cases passed |
| Public regression | Responsive/keyboard/axe, no-change after fixture cleanup, no-draft-leak and intentional empty | Passed |

Also rerun: 114/114 unit tests, lint, dependency audit (no known vulnerabilities),
and diff whitespace check. Source scan found no service-role client,
`dangerouslySetInnerHTML`, TypeScript ignores or ESLint disables in `src`.
The read-only browser smoke also confirmed no public `/admin` link.

After cleanup: one active local admin; 8/4/3/2 published records; zero assets and
zero unfinished retired cleanup jobs. `.env.local` hash remained unchanged.

Limits: no hosted/production database verification, no migration reset/reapply in
this re-audit, no new unavailable-source fallback run (the existing fallback
implementation is unchanged), and no claim that automation replaces human review.
Asset cleanup remains a protected retry endpoint, not an automatic scheduler or a
new dashboard menu. Phase 4 guide/hardening/final acceptance remains separate.

## Local preview

The existing isolated reviewer app at `http://127.0.0.1:3101/admin/login` is
updated with only the intended admin source changes. Credentials remain in the
ignored local fixture; do not copy them into documentation or commits.

Screenshots: ignored `artifacts/admin-ui/{divisi,pengurus,riset,dokumentasi}-{320,640,1440}.png`.
The isolated production check uses port 3102 and is stopped after verification.
The local database and port-3101 reviewer app remain available for manual review.

## Login follow-up

The user requested the remaining login presentation before proceeding to Phase 4.
The page now shares the workspace's blue/ink palette, typography and control
radius. A CSS module contains the styling; the Server Action and authorization
logic are unchanged. The form preserves browser validation and password-manager
autocomplete, disables its fieldset while pending, and supports an explicitly
labelled password visibility toggle. Controlled email remains after rejection;
the uncontrolled password is cleared by React's existing form reset.

`tests/integration/admin-login-ui.mjs` failed first on the missing visibility
control, then passed on both the dev preview and a fresh production build:
320/640/1440px reflow and full-page axe, show/hide, wrong credentials, retained
email/cleared password, actual non-admin rejection, keyboard admin login/logout.
Screenshots `artifacts/admin-ui/login-{320,640,1440}.png` were inspected.
The production four-section UI checks, 114 unit tests, lint, build and typecheck
also passed after this follow-up. No dependency or auth/schema change.

Port 3101 is updated for manual review. The temporary production server was
stopped; the user's port 3000 and unrelated local edits remain untouched.
The next planned task is P4-01; Phase 4 completion and human approvals are not
implied by these login checks.

## Professional status pages

Replaced the default English 404 and the visible "Admin access denied." with
localized, actionable status screens:

- 404: "Halaman tidak ditemukan", an explanation to check the address, and a
  real home link. The public 404 has no admin link.
- Denied: "Akses ditolak", an explanation of authorized-admin access, login/home
  links and a non-sensitive instruction to contact the account administrator.
  No role/account detail, underlying error or fabricated HTTP 403 is displayed.

The shared `StatusPage` uses a scoped CSS module and preserves the existing
authorization flow. The root layout imports the module for direct unmatched-route
requests: screenshot inspection and a new computed-style assertion caught that
the 404 initially rendered without its page stylesheet. That regression now
passes on direct visits in dev and production. No global CSS selector changed.

Fresh verification: `tests/integration/status-pages.mjs` passes HTTP 404,
localized content, no admin navigation on denied routes, all five protected-page
denials, keyboard login recovery, 320/640/1440px and axe. Production login tests
and the complete public homepage regression passed after the root stylesheet
import. Build/typecheck, lint and 114 unit tests passed. Screenshots in
`artifacts/admin-ui/{not-found,access-denied}-{320,640,1440}.png` were inspected.
No database/auth action change or new dependency; port 3101 stays available.
