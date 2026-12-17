# Phase 3 — Four editorial sections

Work remains on `feature/phase3-divisions`, including the earlier P3-01 work.
No hosted database writes, `.env.local` edits, new dependency, auth flow,
database migration, public admin link or event model was introduced.

## Delivered

| Admin URL | Editable content |
| --- | --- |
| `/admin/divisi` | Name, description, existing icon, highlight, status, order |
| `/admin/pengurus` | Name, role, optional photo, status, order |
| `/admin/riset` | Category, real date-only, title, description, author, CTA label, optional HTTPS or PDF/slide/document, optional cover, status, order |
| `/admin/dokumentasi` | Uploaded image, required alt, optional caption, status, order; existing two static images remain supported |

All sections support create/edit/delete, draft/published and order editing.
Order is a single-row atomic edit, with deterministic ID tie-breaking; there is
no multirow swap operation. IDs are generated on the server and timestamps
remain database-controlled. Edit/delete compares the original `updated_at`,
so stale forms cannot silently overwrite a newer change.

## Assets

The existing P2 upload widget and protected endpoints are reused. Select an
existing asset or upload a new one, then save the content reference.
Replacing an asset updates its bytes immediately while preserving its ID.
Detaching a photo/file/cover takes effect only after saving the content.
Content deletion does not automatically delete shared files.

To delete unused bytes, first detach and save (or delete the content), then
select the unused asset in an upload panel and use **Hapus aset**. P2 continues
to deny deletion while any reference remains. New documentation cannot be saved
without an uploaded image; replace its image or delete the documentation instead
of leaving a broken required reference.

Informative image references require valid image metadata and nonblank asset
alt. Member photo alt comes from the asset. Documentation has its own required
alt; new uploads also require asset alt. No new decorative-image mode is added.
Missing/private public photos use the existing member illustration; unavailable
optional covers are omitted and unavailable research files disable the CTA.
Unavailable required uploaded documentation images are omitted rather than
rendering a broken image. Uploaded images use the protected `/api/assets/{id}`
proxy with `unoptimized` to avoid caching private proxy responses in Next Image.

Research accepts either a safe HTTPS URL or one approved file kind, not both.
Without a destination the original disabled button remains. An active
destination removes the contradictory “Pratinjau konten” indicator; the static
educational investment disclaimer is unchanged. CTA downloads use the current
published asset ID, so file replacement changes the downloaded bytes.

## Public rendering and security

- Anonymous clients, explicit published filters and safe per-section projections;
  no admin cookies, status, timestamps, ownership or private Storage paths in
  public card props.
- Successful empty queries remain empty, including after unpublishing everything.
  Unavailable sources use the original static examples; fallback is not merged
  into successful results or written back into the database.
- Existing layout, section headings/eyebrows/anchors and other sections are
  preserved. Members retain their illustration labels only when using the
  placeholder. Documentation remains `figure` + `Image fill` + `object-cover` +
  4:3, with a caption only when set; it is not an event listing.
- Whitelisted keys, duplicate rejection, text bounds, markup/control rejection,
  strict status/order, UUID references, safe HTTPS and real calendar validation.
  Asset kind, public flag and informative alt are verified before referencing.
- Each Server Action independently verifies the active admin; existing RLS
  independently denies anonymous/non-admin writes. Framework CSRF checks remain
  enabled. Revalidation targets `/` and the changed admin section; failures after
  a successful write report a saved/refresh-partial outcome.

## Evidence

| Check | Result |
| --- | --- |
| Full unit suite | 114/114 passed |
| Existing local pgTAP suites | 103/103 passed, no schema changes |
| Real local Auth/PostgREST/Storage | All three new sections passed CRUD, publish/unpublish, order, stale guards, safe projections, direct anonymous/non-admin denial and referenced-asset delete protection |
| Dev browser | Pengurus, Riset and Dokumentasi passed upload/replace/detach, CRUD, status/order, no-change/no-draft-leak/intentional-empty, keyboard confirmation and zero axe violations at 320/640/1440px |
| Production build | Passed with explicit local environment overrides |
| Lint / typecheck / audit | Passed; no known dependency vulnerabilities |
| Final combined production browser/action replay/public regression | Passed for all four sections, including anonymous/non-admin/cross-origin action replay; public regression passed all 14 viewports and existing keyboard/navigation/zoom/axe checks |
| Public optional content | Published photo, cover/file CTA and caption states passed section-scoped axe and responsive checks at 320/640/1440px |
| Real unavailable-source fallback | After stopping the local API, production home stayed HTTP 200 with original 8/4/3/2 examples, labels, disabled CTA and static disclaimer |

PDF fixtures verify signature/transport and replacement bytes, not complete PDF
document semantics. Browser image checks scroll lazy images into view and decode
them; an unloaded lazy image is not treated as evidence of a broken asset.

The tests caught a long MIME hint overflowing at 320px and repeated upload
landmark names. The embedding widget now wraps long text and labels each upload
region with its content context. Assertions and axe rules were not disabled.
One dev server reached its lifetime limit; it was restarted with a longer limit.

**Outside-scope observation:** the additional default-rules full-page axe probe
reported `label-content-name-mismatch` on the pre-existing public header brand
link (`GIBEI UISI — Beranda`). The new optional-content audits are scoped to their
changed sections; the existing full public regression and its WCAG tag set were
not changed or weakened. The header was not modified in Phase 3; its expanded
accessibility review belongs to the already-planned Phase 4.

Local test cleanup restored exactly 8/4/3/2 published seed records, zero assets
and zero uncompleted retired cleanup jobs. The owned test app and local stack
are stopped after verification. The user subsequently authorized local commits,
one file per commit. Push and merge are not part of that authorization.

Ignored screenshots: `artifacts/phase3/`. The standalone Divisi evidence is in
`docs/phase3-divisions.md`; its P3-01-only status is historical.

## Local verification commands

Use Node 24.22.1 and the isolated stack/fixture from `docs/phase2-recovery.md`.
Never point these integration tests or their app instance at a hosted project.

```powershell
$env:LOCAL_SUPABASE_FIXTURE = (Resolve-Path '.tools/supabase-phase2-local/test-accounts-private.json').Path
node --test "tests/unit/*.test.ts"
node tests/integration/divisions.mjs
node tests/integration/editorial.mjs
node tests/integration/divisions-browser.mjs
$env:P3_SECTIONS = 'pengurus,riset,dokumentasi'
node tests/integration/editorial-browser.mjs
# After stopping only the disposable local API, while its Next app is still up:
node tests/integration/editorial-fallback.mjs
pnpm lint
pnpm typecheck
pnpm build
pnpm audit
pnpm test:ui
```

Browser scripts default to local Next at port 3101. Set `UI_BASE_URL` to that
same address for the public regression (its normal default is port 3000).
Playwright/axe can be supplied through `UI_PLAYWRIGHT_MODULE` / `UI_AXE_MODULE`.
Set local Supabase URL/key overrides before **both** build and start; Next
inlines public environment values. Do not edit `.env.local`.

P3-CP1/P3-CP2 human review remains open. Phase 4, remote deployment and applying
previous migrations to a hosted project are not part of this task.
