# Admin UI refinement

Approved request: revise the plain admin UI using anti-slop design guidance and
fix the active navigation label that becomes unreadable. Operate mode: a small
editorial workspace for one administrator, not an analytics dashboard.

Preserve the existing blue GIBEI identity, installed Inter/Jakarta fonts, four
sections, real content and Server Actions. No dependency, database, role, public
layout or `.env.local` changes. Preserve unrelated working-tree changes.

1. [x] Add a browser regression proving the active-link contrast failure.
2. [x] Refine the shell: restrained blue navigation, desktop rail, mobile
   navigation in normal document flow, clear focus/hover/active states.
3. [x] Improve content hierarchy: compact record summaries, Draft/Published
   badges and explicit native edit disclosures; preserve mounted unsaved forms.
4. [x] Adapt interaction tests to open editors through actual summary controls,
   without removing CRUD, validation, asset, auth or CSRF assertions.
5. [x] Verify desktop/mobile screenshots, keyboard, axe, previous regressions,
   lint, types, build, unit and local integration checks. Keep manual review
   separate. Publish the updated local preview without interrupting port 3000.
6. [x] Follow-up requested by user: align the login screen with the workspace;
   preserve server authorization, password-manager support, pending/error states
   and keyboard login. Verify actual failed/non-admin/admin login and logout.
7. [x] Follow-up requested by user: professional localized 404/access-denied
   screens, working home/login recovery links, no authorization changes, and
   direct-visit styling/HTTP status/keyboard/responsive/axe regressions.

Implementation increments remain at most five implementation/test files.
No commit/push unless requested. Keep the existing review data; do not reset DB.

Visual rules: light work surface, dark blue brand/navigation, full-border/tinted
active state, no gradients, decorative metrics, fake activity, extra icon package
or motion library. Borders define hierarchy; 8px controls and 12px panels.
Public and legacy `docs/DESIGN.md` remain outside this refinement.
