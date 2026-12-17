# Publication articles: verification evidence

Scope: approved stable-ID detail pages, plain-text body, existing Riset admin and
attachment workflow. Baseline main `a1d07c8`. Phase 4 remains separate.

## Implemented decisions

- Nullable `article_body`, 50,000 Unicode code points, plain text with canonical
  LF newlines. Legacy inputs without the field normalize to NULL. The optional
  domain property represents old seed/input shapes; DB column is nullable.
- Anonymous published-only detail reader; safe, distinct found/missing/unavailable
  results. Metadata uses the same request-memoized published reader.
- Homepage query explicitly omits article body. Card DTO contains only metadata,
  safe asset identifiers and internal `articleHref`; source/file `href` remains
  available to the detail DTO. Static fallback `articleHref` is null.
- Internal CTA and detail source links are separate. Existing research labels
  and file bytes are preserved. No dependency, role or storage policy change.
- Content writes invalidate home, admin and the affected detail URL after a
  successful version-checked write. Asset changes conservatively invalidate the
  whole `/publikasi/[id]` page pattern as well as home. This avoids a racy extra
  reference lookup and covers shared file/cover and partial-applied outcomes.
- New reading page has its own root/home links; it does not reuse homepage-only
  hash navigation. Other homepage sections/heading/disclaimer remain unchanged.

## Red → green and corrections

- SQL tests first proved the column absent; A1 additive migration made all 131
  assertions pass. Separate disposable DB rollback/reapply preserved legacy data.
- Body validation tests failed before implementation, then covered optional/
  legacy inputs, 50k Unicode bounds, unknown keys, File inputs and controls.
- Reader tests failed before the module existed; now verify published/id filters,
  DTO stripping, missing versus unavailable, and body-free list selection.
- Revalidation tests failed on old home-only behavior, then passed with detail
  invalidation and the required `page` argument for asset pattern invalidation.
- Real browser round trip exposed multipart CRLF conversion; normalized to LF
  before counting/storing text, with a regression test.
- Installed Next 16.4.6 error guide distinguishes `reset` from `retry`.
  Actual outage recovery first failed with reset-only behavior; the boundary
  now uses `retry()`, and the same stop/start/retry test passed.
- Supabase's dynamic select type required narrowing unknown result data at the
  boundary; no ignore/suppression or unsafe error details were introduced.

## Actual local verification

| Gate | Result |
| --- | --- |
| Unit tests | 124/124 passed |
| Local SQL (existing + new) | 131/131 passed |
| Production Webpack build and typecheck | Passed, isolated matching source |
| Lint and audit | Passed; no known vulnerabilities |
| Real article browser workflow | Passed |
| Four-section API/RLS integration | Passed |
| Four-section production browser CRUD/assets/action replay | Passed |
| Seven previous Phase 3 review regressions | Passed |
| Admin navigation/editor, login, status-page browser checks | Passed |
| Path takeover/concurrent replace/persistent cleanup/20 MiB HTTP fixture | Passed |
| Full public homepage responsive/keyboard/axe regression | Passed |
| Actual source outage + old home fallback + retry recovery | Passed |

Article browser checks include draft body save/load, rejected 50,001-character
save preserving unsaved text, admin/anonymous draft URL/metadata denial,
same-tab card navigation, literal script/markup inertness, source URL,
320/640/1440px + axe, edit/unpublish/delete revisits and legacy/missing articles.
Screenshots in ignored `artifacts/research-articles/article-{320,640,1440}.png`
were visually inspected.

The old research browser assertions intentionally now follow the internal CTA to
the detail page before checking the PDF/source link. Original/current replacement
bytes, optional cover, absent attachment, no draft leak, intentional empty and
three other sections remain asserted. Native disclosure tests explicitly open
editors again after action-replay/revalidation before interacting with the form.
No assertions or security checks were removed or disabled.

Final copy review also corrected the Riset helper text: leaving file and source
empty hides the attachment section; it no longer claims that the article CTA
becomes disabled. This wording-only adjustment does not change validation or
publication behavior.

Tests ran serially when they mutated shared fixtures. Application builds used
explicit local URL/key overrides without changing `.env.local`; the isolated
nested source folder emitted a workspace-root warning, not a hidden suppression.
Its production server used port 3102; the reviewer app stays on 3101.

## Data and limits

After the completed integration/outage run: one active admin, 8/4/3/2 published
records, zero owned article fixtures, zero non-null seeded bodies, zero assets
and zero unfinished retired cleanup jobs. No fabricated article text remains.
Account sign-ins and integration publish/unpublish naturally update timestamps;
the A1 legacy hash comparison is recorded separately, not claimed as an
unchanged-timestamp guarantee after the entire integration suite.

No hosted migration, production deployment or remote DB test. No public draft
preview, full rich-text/Markdown support, scheduled publishing, new roles or
comments. Automation does not replace human acceptance. Missing routes may stream
before notFound (Next convention); tests assert absent draft data and noindex
rather than falsely requiring every streamed response to be HTTP 404.

Sources: installed Next docs `dynamic-routes.md`, `not-found.md`, `error.md`
(`retry` versus reset), forms guide and revalidation guidance. Migration/rollback
details: `docs/publication-articles-migration.md`. Admin guide:
`docs/publication-articles.md`.
