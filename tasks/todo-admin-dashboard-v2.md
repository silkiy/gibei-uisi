# Checklist: Admin Dashboard Landing Page (Approved Spec v2)

**Spec:** `tasks/spec-admin-dashboard.md`
**Plan:** `tasks/plan-admin-dashboard-v2.md`
**Scope:** One admin; four sections; Supabase; draft→published; no review; preserve public markup/layout + titles + other sections.
**Rules:** One task at a time; write failing test first where practical; acceptance + verification required; dependencies ordered; **S/M only; no task >5 files**; no implementation before plan approval; no remote DB; no secrets; no test weakened; no overwriting existing untracked work; inspect `git status` first.
**Status:** P1–P3, admin UI refinement dan artikel publikasi sudah digabung hingga PR #91 (`a05a3d7`). Engineering/verifikasi lokal Fase 4 selesai: **130/130 unit**, **146/146 pgTAP**, build/typecheck/lint/audit, production browser/regresi dan outage/retry lulus. Urutan per konten dipertahankan. Hasil audit historis: `docs/phase4-admin-audit.md`; hardening dan batas hosted: `docs/phase4-hardening.md`; panduan operator: `docs/admin-dashboard.md`. Human review akhir/deployment tetap terpisah; jangan mengklaim hook aktif pada paket hosted yang tidak mendukungnya. Tidak ada remote DB, push/merge, role baru atau redesign UI.
**Existing conflicts:** latest user scope is **one admin**; older untracked + historical drafts mention `review`, 3-admin, or broader sections; reconcile rather than silently canceling. `next-env.d.ts`, existing tasks, `src/lib/admin`, `supabase`, `tests`, `.github`, `docs/rebuild-v2.md`, PRD, and older `rebuild/website-v2` work are not blank slate. No remote/production apply; no secrets.

## Phase 1 — Foundation

- [x] **P1-01 Reconcile spec + existing scaffolding + contracts.**
  Inspect existing untracked `src/lib/admin`, `supabase`, `tests`, and drafts. Correct contracts to match one-admin + four sections + no review; verify fields, `PublishStatus`, `AssetKind`, `FORBIDDEN_INPUT_KEYS`, validation, no `events`; record conflicts; don’t overwrite blindly.
  **Acceptance:** contracts + validation match approved scope; stale “3 admin” wording corrected; no mass-assignment keys; no forbidden fields; no claims existing code works; conflicts documented.
  **Verification:** relevant `node --test "tests/unit/*.test.ts"`; `pnpm typecheck`; `git diff` review; no remote.
  **Dependencies:** None. **Scope:** S.
  **Files likely touched:** `src/lib/admin/contracts.ts`; `src/lib/admin/validation.ts`; `src/lib/admin/seed.ts`; `tests/unit/admin-validation.test.ts`; `tasks/spec-admin-dashboard.md`. *(Do not edit tasks/spec unless correction approved.)*
  **Bukti:** Node `v24.22.1`; full unit at P1-01 **6/6 passed**; `pnpm typecheck` **passed**; `pnpm build` **passed**; changed-files ESLint **passed**; no test weakened. Conflicts recorded in `tasks/plan-admin-dashboard-v2.md`, incl. **one admin vs existing 3**, `FORBIDDEN_INPUT_KEYS` `role`/`status` + per-action allowlist, `Public*` audit/draft removal, `.event-card` baseline check, seed verification, stale comments. Repo-wide `pnpm lint` **passed** in current env + verified clean `origin/main`; local injected ignored `.github` runtime conflict separately noted, no checks disabled. `.event-card` + Contact baseline checks corrected; **full `pnpm test:ui` passed incl `checkSectionViewport` + axe + responsive**; cached Playwright + axe modules are available.
  **Corrections made:** `AdminUser` one active admin; `Public*` omit `createdAt`, `updatedAt`, `status`; `FORBIDDEN_INPUT_KEYS` add server-controlled + admin-role + camel/snake aliases; correct unit-test command in `tasks/spec-admin-dashboard.md`. `seed.ts` inspected; `supabase` draft reconciled + isolated tested; **not applied remote**.
  **Rekonsiliasi verifikasi 2026-12-11:** currently full repo unit **30/30 passed**; `pnpm typecheck` + `pnpm build` passed; changed Phase1 + P1-01 files lint passed; protected `/admin` + four sections + login rendering + anonymous denial verified. `P1-02`–`P1-05` evidence recorded below.

- [x] **P1-02 Add verified Supabase SSR + safe env placeholders.**
  Confirm `@supabase/ssr` latest compatible version + official Next 16 + Supabase guidance; add dependency only after separate approval; add non-secret env names; retain `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; no `service_role`; no `.env.local`.
  **Acceptance:** dependency pinned through pnpm; `.env.example` has placeholders only; no secret printed; no runtime claim without env test; lockfile updated; `NEXT_PUBLIC_*` contains publishable key only.
  **Verification:** `pnpm install`, `pnpm typecheck`, `pnpm build`, `git diff --check`, secret scan, confirm `.env.local` untouched.
  **Dependencies:** P1-01. **Scope:** S.
  **Files likely touched:** `package.json`; `pnpm-lock.yaml`; `.env.example`.
  **Bukti:** `@supabase/ssr@0.12.7`; registry latest check **0.12.7**; `pnpm install --frozen-lockfile`; `pnpm-lock.yaml`; official Supabase Next.js + `@supabase/ssr` source checked; `.env.example` `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` placeholders only; `NEXT_PUBLIC_*` publishable key only; no `service_role`; no `.env.local`; no secrets; typecheck + build + `git diff --check` + secret scan; `.env.local` untouched. **No runtime DB claim.**

- [x] **P1-03 Server Supabase session + `requireAdmin`.**
  Create per-request server client using cookies; read session server-side; `requireAdmin()` verifies `auth.getUser`, then checks `admins.user_id` + active one-admin membership; `auth.uid()` used inside RLS; no client DB; no service-role; no render-only protection; safe generic denial.
  **Acceptance:** anonymous + non-admin rejected; active admin accepted; session restored/refreshed per official provider pattern; secure cookies; no secrets in output; auth check can be tested; RLS still independently enforces.
  **Verification:** unit tests with mocked `auth.getUser` + `admins`; changed-file lint + repo-wide `pnpm lint` **passed**; `pnpm typecheck`; `pnpm build`; RLS negative + positive.
  **Dependencies:** P1-02. **Scope:** M.
  **Files likely touched:** `src/lib/supabase/server.ts`; `src/lib/admin/auth.ts`; `tests/unit/admin-auth.test.ts`.
  **Bukti:** `@supabase/ssr` official session restore/refresh `src/proxy.ts` + `getClaims`, server `getUser` for verified admin auth; `requireAdmin` `.eq('user_id', userId).eq('is_active', true).maybeSingle`, no caller-supplied identity/role/active flag; `AdminDeniedError`; login rejects + `signOut` non-admin; logout. Unit **admin-auth** anonymous + auth error + verified non-admin + admin lookup error + active admin; currently full unit **30/30**; typecheck + build; changed-file lint. RLS independently verified. Repo-wide `pnpm lint` **passed**. No secrets; no `service_role`.

- [x] **P1-04 Reversible one-admin schema + RLS + ordered content + safe seed.**
  Reconcile existing `supabase/migrations/20261205000000_admin_dashboard.sql`, not create duplicate; schema `admins`, `assets`, `divisions`, `members`, `research`, `documentation`; no `events`. One active admin; `is_admin()`; `auth.uid()`; `is_active`; FK; checks; indexes; `status`, `sort_order`, `created_at`, `updated_at`; `draft|published`; `updated_at` trigger; safe field types + limits. Public reads only `published`; admin mutations only `is_admin`; `with check`; public field safety; asset FKs; deterministic order. Reversible; seed current content labeled contoh; reproduce 8 + 4 + current research + 2 docs when accurate; no invented official content.
  **Acceptance:** apply re-run on empty isolated DB; rollback; anonymous + non-admin read private/draft denied + mutation denied; admin mutate; public reads only published; order; one active admin; no service role; no secrets; no old schema touched; no remote; no duplicate stale migration.
  **Verification:** `supabase start`; `supabase db reset`; `supabase test db`; rerun reset; RLS negative + positive tests; `pnpm typecheck`.
  **Dependencies:** P1-01; P1-03. **Scope:** M.
  **Files likely touched:** `supabase/migrations/20261205000000_admin_dashboard.sql`; `supabase/tests/admin_dashboard.sql`; `src/lib/admin/seed.ts`; `tests/unit/admin-seed.test.ts`. *(List ≤5; reconcile existing file.)*
  **Bukti:** reversible SQL + corrected rollback order + `drop policy assets_public_read` + reapply. Schema + FK + checks + `sort_order` + `id` + `draft/published` + timestamps + trigger + `admins_one_active`; `is_admin` `auth.uid()` + `is_active`; public + admin policies + `with check`; revoke anonymous mutations + admins protections; safe reproducible `on conflict do nothing`; no `events`; no `review`; no `service_role`; no secrets; no remote. `tests/unit/admin-seed` + repo `supabase/tests/admin_dashboard.sql` (`plan(61)`); full repo unit **30/30**; typecheck + build. Temporary **PostgreSQL 17.11 + Supabase `auth` stubs**: apply + re-apply + seed + RLS + checks. **Isolated Supabase CLI 3.6.0 + PostgreSQL 17.12:** `supabase start`; `supabase db reset`; `supabase test db`; reset + test + reset + test; **61/61**; `plan(61)`. Original test `throws_ok` on non-admin `UPDATE` corrected because RLS `USING=false` returns **no rows**, not `42501`; added no-mutation check; no checks disabled. Custom checks `supabase start`; actual admin + non-admin + anonymous + inactive admin; `requireAdmin` active + denied; `is_admin`; published/draft; insert/update/delete; `admins_one_active`; `order sort_order,id`; `updated_at`; **rollback + reapply + test**. Actual `requireAdmin` admin + non-admin verified. `supabase stop`. Supabase storage **not** in P1-04 scope; **P2-01 checked; P2-02+ pending**. **Not applied remote.**

- [x] **P1-05 Protected admin shell + login/logout + four nav sections.**
  `/admin/login`; `/admin`; `/admin/divisi`; `/admin/pengurus`; `/admin/riset`; `/admin/dokumentasi`; server-side protection on every page + layout + action + route + RLS; no render-only; no public signup; no `service_role`; login/logout server actions; error/success; accessible keyboard + responsive shell; preserve public landing + no new public change; placeholders okay until vertical slices.
  **Acceptance:** anonymous + non-admin denied server-side + API + RLS; admin can login/logout; only `/admin/login` public within admin; four nav items; active state; labels + focus; 320px + wider; no secrets.
  **Verification:** auth negative + positive tests; changed-file lint + repo-wide `pnpm lint` **passed**; `pnpm typecheck`; `pnpm build`; Playwright keyboard + a11y + responsive; verify public unchanged.
  **Dependencies:** P1-03; P1-04. **Scope:** M.
  **Files actually used:** `src/app/admin/(protected)/layout.tsx`; `src/app/admin/(protected)/[[...section]]/page.tsx`; `src/app/admin/login/page.tsx`; `src/app/admin/login/actions.ts`; `src/components/admin/AdminShell.tsx`; `src/proxy.ts`.
  **Bukti:** protected optional catch-all admin + login; `requireAdmin` independently in layout + page; login `signInWithPassword`, `requireAdmin`, `signOut` non-admin, no extra keys, safe errors, `revalidatePath`, redirect; logout `requireAdmin` + `signOut`; four `ADMIN_SECTIONS`, active `aria-current`, labels, keyboard focus + skip link, responsive classes, logout, error + success components on login. Build emits `/admin/[[...section]]` + `/admin/login`; runtime `/admin`, four sections + login **200**; anonymous `/admin`, `/admin/divisi`, `/admin/pengurus`, `/admin/riset`, `/admin/dokumentasi` denied; only login accessible; no `service_role`; no secrets. Full repo unit **30/30**; typecheck + build; changed-file lint. **Actual admin + non-admin Supabase session verified** in isolated local; actual `requireAdmin`. **Full Playwright keyboard + a11y + responsive verified**; `pnpm test:ui`. **Public header correction:** `Portal Admin` button **not used**; no public button/link; admins use `/admin` + `/admin/login` **URLs only**; `Portal Admin` + `.portal-link` count **0**; `Open Recruitment` remains. Phase1 removal retained + explicitly approved.

### Checkpoint P1-CP — Foundation
- [x] Relevant tests + `pnpm lint` + `pnpm typecheck` + `pnpm build`.
  Relevant unit **30/30** + `pnpm test:ui` + `pnpm typecheck` + `pnpm build` **passed**; changed-file lint **passed**. `pnpm lint` **passed** repo-wide; no test weakened.
- [x] Admin protected; one active admin; no public signup; no service-role; no secrets.
  `requireAdmin`, protected routes, `admins_one_active`, RLS, no `service_role`, `.env` untouched + secret scans + runtime anonymous + source checks. **Actual admin + non-admin session tested** in isolated Supabase.
- [x] RLS negative + positive; migration + seed on isolated DB if available.
  Temporary PostgreSQL + Supabase `auth` stubs + **isolated Supabase CLI**; RLS anonymous + non-admin + admin; migration apply + re-apply; **reset + test + reset + test + reset + test**; Supabase `plan(61)` **61/61**; seed `8+4+3+2`; checks; `updated_at`; `admins_one_active`; **rollback + reapply + test**. No remote.
- [x] Public landing no-change baseline recorded; **not claim passed unless run**.
  **`.event-card` corrected** to actual `#kegiatan figure` + `img` + preserved count + added image check; Contact `8→9` actual `Partners` correction; `EventsSection` layout unchanged. **No `Portal Admin` button**; URL `/admin` + `/admin/login` only; `Portal Admin` + `.portal-link` count `0`; `Open Recruitment` intact. `/`, `/admin` + public render checks; `git diff`. **Full `pnpm test:ui` passed**: responsive matrix; `checkSectionViewport`; `checkHeroSection`; keyboard; Contact; `checkContactSection`; axe `0` violations; no external requests; no errors; no bad responses; no test weakened. `checkSectionViewport` corrected `beranda` scope, not source `min-height`. Full **screenshot-diff** not separately claimed; source/content/layout unchanged.
- [ ] Human review before proceeding.

### Phase1 verification findings + corrections
1. **`.event-card` baseline mismatch** on `origin/main` **resolved**: corrected test `.event-card`→`#kegiatan figure`, retained count `2`, added `#kegiatan figure img` count `2`, no component class added, no checks removed, no test weakened. Contact baseline **corrected `8→9`** actual `Partners`. Original `.event-card` check passed. Contact check passed. Full `pnpm test:ui` **passed incl `checkSectionViewport`.**
2. **`Portal Admin` public change:** explicitly approved **no Portal Admin button**. Public header has no `Portal Admin`, no `.portal-link`, no `/admin` public link. Admins use **`/admin` + `/admin/login` URLs only**; cleaner professional header. `Open Recruitment` remains. Original disabled placeholder restoration commit reverted + replaced with removal commit.
3. **Repo-wide lint:** `pnpm lint` **passed** repo-wide in current env + verified clean `origin/main`. We inspected local injected **ignored + untracked** `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs`; removed `crypto`, `serializedToolInput`, `toolInput`, `payload` in local runtime + verified before/after outputs identical, but **no repo commit**. **No checks disabled; no `.gitignore` change.** Origin repo doesn’t contain file; remote isn’t blocked.
4. **Supabase full verification:** isolated **Supabase CLI 3.6.0 + PostgreSQL 17.12**, no remote. `supabase start`; `supabase db reset`; `supabase test db`; reset + test + reset + test; `supabase test db` **61/61**; `plan(61)`. Failed **test corrected**, not schema/check weakened: `throws_ok` `42501`→`lives_ok` + unchanged title because RLS `USING=false` **no-op**; coverage increased `plan(60)`→`plan(61)`. Rollback initially failed; corrected `drop policy assets_public_read` + order; rollback + reapply + test passed. Custom checks + actual admin/non-admin + `requireAdmin` + order + `updated_at` + `admins_one_active`. **Not verified:** `supabase test db` cannot run against remote; no Supabase storage; no production.
5. **Phase1 scope correction:** `Portal Admin` conflict resolved removal + URL only. Other teammate changes inspected; don’t restore event model/review/3-admin; reconcile only relevant stale comments/conflicts separately; no orthogonal rewriting.
6. **Checklist accuracy:** P1-01–P1-05 implementation `[x]`; P1-CP checks relevant tests + lint + typecheck + build + RLS + migration + seed + public baseline + `pnpm test:ui` + axe + responsive `[x]`, **human checkpoint `[ ]`**. Separate screenshot-diff not claimed; no other full-test blocker.
7. **`.event-card`, `Portal Admin`, repo-wide lint, Supabase verification** choices applied step by step; `checkSectionViewport` corrected; `pnpm test:ui` + axe + responsive passed; **human review remains**. P2-01 checked; P2 otherwise not started.

## Phase 2 — Assets

- [x] **P2-01 Private asset storage + safe serving + metadata.**
  Create private Supabase Storage bucket; storage policies; server-side signed URL or app route serving; safe object names; `assets` metadata checks; `is_public`; kind/mime/size/width/height/alt/caption/title; `storage_path`; `bucket`. Public serving requires published reference + safe published asset; admin serving requires `is_admin`; no public raw dir; no service-role; safe cache headers + content type.
  **Acceptance:** valid published image + document served; draft/unreferenced/private denied anonymous; admin can access private; no path traversal; no signed URL leakage of private asset; public static fallback still works; referenced safe delete + safe replace implemented in P2-03.
  **Verification:** Supabase Storage + RLS tests; unit route tests; auth negative; `pnpm lint`; `pnpm typecheck`.
  **Dependencies:** P1-04; P1-05. **Scope:** M.
  **Files likely touched:** `supabase/migrations/20261211000000_admin_dashboard_assets.sql`; `src/app/api/assets/[id]/route.ts`; `src/lib/admin/assets.ts`; `supabase/tests/admin_dashboard_assets.sql`; `tests/unit/asset-serving.test.ts`. *(Repo `tsconfig` adds `allowImportingTsExtensions` for repo `.ts` Node tests; no emit.)*
  **Bukti:** private `admin-assets` bucket + `public=false`; storage admin + public policies; P1 `assets` + published refs; app-route **not** `createSignedUrl` public redirect, instead verified server-side + **temporary `createSignedUrl(60)` + server proxy**; no raw public dir; safe UUID + `isSafeStoragePath`; `bucket='admin-assets'`; `kind`; lowercase allowed `mime` + kind; `size_bytes>0`; `width`/`height`; `alt` + `caption` + `title`; `storage_path` + `bucket`; `is_public`; `created_at`. We don't return raw `storage_path`, `bucket`, signed URL; no `service_role`; no draft/private/unreferenced public; admin `is_admin`; `Cache-Control:no-store`; `Content-Type`; `X-Content-Type-Options:nosniff`; `Content-Disposition:inline`. Safe errors. Unit **asset-serving** + currently full unit.
  **Isolated Supabase + actual:** migration reset+test + reset+test **73/73** (P1 `61` + P2 `12`); valid `members` **PNG** + `research` **PDF** + alt + caption + title + metadata; `storage` object upload; `is_public`; published refs; anonymous `private` + `unreferenced` + `draft` denied; admin private; no path traversal; no `signedUrl` + `storage_path` leak; content bytes + `Content-Type`. App `/api/assets/[id]` `image/png` + `application/pdf`, `no-store`, `nosniff`, `inline`, safe `404`. Public rendering unchanged + static fallback + `/` render. **Safe replace/delete implemented P2-03; referenced delete tested at app layer; no new isolated Supabase run in current session.** No remote.
  **No claim:** Supabase remote; `checkSectionViewport` + full `pnpm test:ui` + axe + responsive verified; separate screenshot-diff not claimed. **P2-02 + P2-03 now checked.**

- [x] **P2-02 Protected upload + server validation + conservative limits.**
  Route Handler `POST /api/admin/assets` (not Server Action body-size workaround); admin-only + same-origin + `requireAdmin` + RLS; allowed kinds; image JPEG/PNG/WebP; PDF; slides `.ppt/.pptx`; documents `.doc/.docx`/`text/plain` only; verify actual content **signature** + server MIME + extension matching + per-kind server size + required fields + safe generated name; reject SVG/HTML/executable + MIME palsu + oversized + unsafe paths + unknown keys; no client-only checks; no secrets.
  **Confirmed conservative per-kind size limits:** `image` **5 MiB**; `pdf` / `slide` / `document` **20 MiB** each. **Confirmed MIME allowlist:** `image/jpeg`, `image/png`, `image/webp`; `application/pdf`; `application/vnd.ms-powerpoint`, `application/vnd.openxmlformats-officedocument.presentationml.presentation`; `application/msword`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `text/plain`. No SVG/HTML/executable. Matching extensions; OLECF `.doc`/`.ppt` internal stream + OOXML `.docx`/`.pptx` package signatures; safe UTF-8 `.txt`.
  **Acceptance:** valid accepted; invalid type + invalid signature + oversized + spoofed MIME + SVG + HTML + exec + unsafe name rejected; admin-only; server-created `id` + `storage_path` + safe generated name; `alt` + caption + title + kind + metadata validated; upload returns safe fields only; partial upload + DB sync cleans generated object + generated metadata; `revalidatePath('/')`; no service role.
  **Verification:** **66/66 full unit**; `node --test "tests/unit/*.test.ts"`; `pnpm lint`; `pnpm typecheck`; `pnpm build`. **Actual valid upload not run against real Supabase**; no remote.
  **Dependencies:** P1-05; P2-01. **Scope:** M.
  **Files actually touched:** `src/app/api/admin/assets/route.ts`; `src/lib/admin/asset-upload.ts`; `src/lib/admin/asset-validation.ts`; `src/lib/admin/assets.ts`; `tests/unit/asset-validation.test.ts`; `tests/unit/asset-route.test.ts`.

- [x] **P2-03 Reusable upload UI + safe replace + safe delete.**
  `AssetUpload` reusable for member/documentation/research cover/research file; `kind`, `label`, optional `assetId`, `initialAlt`, `initialCaption`, `initialTitle`, `acceptedTypeHints`, `onChange`; label + required alt + optional caption + accepted type hints + error/success; upload `FormData`; replace checks references + storage + kind-safe content; delete checks `members.photo_asset_id`, `research.file_asset_id`, `research.cover_asset_id`, `documentation.image_asset_id`, `documentation.image_path`, `assets.storage_path`, `documentation` + storage references; don’t break published; safe storage + DB removal; no deleting unrelated files; no safe-delete weakening.
  **Replace:** `PUT /api/admin/assets/[id]`; preserve `id`, `kind`, `is_public`, ownership + created timestamps; server-validate kind-safe replacement; safe generated replacement name; upload replacement first; DB `storage_path`, `mime`, `size_bytes`, `width`, `height`, `alt`, `caption`, `title` swap; remove old object only after DB update; on failed replacement upload remove new; on DB update failure remove new + keep old object + old DB `storage_path`; partial cleanup explicit; no kind/mass-assignment changes; revalidate `/`.
  **Delete:** `DELETE /api/admin/assets/[id]`; block `references.total > 0`, incl draft + published; unreferenced delete removes generated metadata + object only; partial DB/object cleanup explicit; revalidate `/`. Referenced safe delete blocked; no safe migration required.
  **Acceptance:** admin add/replace/remove; referenced safe delete blocked or safe migration offered; unreferenced delete removes object + metadata; failed upload/DB sync cleans partial; revalidate `/`; error/success; keyboard; destructive confirmation; responsive 320px; no visual public change.
  **Verification:** unit reference + delete + replace + partial + CSRF + unknown-key + safe-response tests; Playwright upload + reject + keyboard + axe + responsive; `pnpm lint`; `pnpm typecheck`. Full `pnpm test:ui` no-change regression; **66/66 unit**; **`pnpm build`**. No actual Phase3 consumer mounted; no public visual change; no real Supabase upload/replace/delete.
  **Dependencies:** P1-05; P2-01; P2-02. **Scope:** M.
  **Files actually touched:** `src/app/api/admin/assets/[id]/route.ts`; `src/lib/admin/asset-upload.ts`; `src/components/admin/AssetUpload.tsx`; `tests/unit/asset-manage.test.ts`; `tests/unit/asset-references.test.ts`; `tests/unit/asset-route.test.ts`.

### Checkpoint P2-CP — Assets
- [x] Valid + invalid + oversized + spoofed + SVG/HTML/exec rejection; valid accepted.
  P2-02/P2-03 unit + route tests; component reject + upload + keyboard test; per-kind limits; MIME + signature + extension; safe name; invalid + spoofed + oversized + unknown keys; P2-01 private + published checks.
- [x] Admin-only; anonymous no private; published-only public; safe name; alt; safe replace/delete; referenced + unreferenced + partial failure.
  `requireAdmin` + RLS + same-origin + server validation; P2-01 anonymous private/draft/unreferenced denial + published serving + P2-03 references + partial cleanup; no public change.
  **Latest:** permanent path reservations + transactional retirement prevent takeover during Storage removal; pre-upload reservations recover abandoned work; bounded admin retry survives a new Node process. Real path takeover and concurrent replacement regressions passed. Existing ID-based foreign keys remain intact.
- [x] `pnpm lint` + `pnpm typecheck` + `pnpm build`; no regressions.
  **Latest:** **89/89 unit**, typecheck, build, full `pnpm test:ui` + axe/responsive/keyboard, global lint and `pnpm audit` passed. Generated agent runtime excluded from source lint scope; no rule/test suppressions. Earlier 66/66 entries above are historical.
- [x] Isolated Supabase verification: fresh reset/migrations + **103/103 pgTAP**, real authenticated PNG/PDF upload/replace/delete, RLS, private/published serving, fault injection, path takeover, concurrent replace, fresh-process cleanup retry and actual Next HTTP tests passed. No service-role client, remote/production changes or `.env.local` edits.
- [x] Human review/merge confirmed by user; PR #87 is in main at `b57d3ee`. Phase 3 authorized afterwards. Remote migrations are still not applied by this work.

## Phase 3 — Vertical slices per section

### P3-01 — Divisi
- [x] **Divisi CRUD + public rendering + revalidation + no-change.**
  Admin list/form; create/edit/delete; `title`, `description`, `icon` (must match `IconName`; no HTML), `highlight`, `status`, `sort_order`; server validation + auth + RLS + forbidden keys; safe projection; `created_at`/`updated_at` server-controlled; `draft`/`published`; reorder; revalidate `/`. Public `DivisionsSection` reads `published` ordered + fallback; preserve markup/styles/anchor/heading/eyebrow/layout + `division-highlight`; `highlight` not hardcoded to `Strategy`; default 8 + Strategy highlight when seeded; section title/eyebrow not editable.
  **Acceptance:** admin add/edit/delete/order/publish/unpublish; invalid rejected; no mass assignment; draft no leak; published ordered; other section title/layout unchanged; no visual change when content unchanged; no regression in `.division-card` count + grid.
  **Verification:** unit + RLS + rendering + order + no-change + no-draft-leak; `pnpm lint`; `pnpm typecheck`; `pnpm build`; `pnpm test:ui`.
  **Dependencies:** P1-05; P1-04; P2 not required. **Scope:** M.
  **Files likely touched:** `src/app/admin/divisi/page.tsx`; `src/app/admin/divisi/actions.ts`; `src/components/admin/DivisionsAdmin.tsx`; `src/components/home/DivisionsSection.tsx`; `tests/unit/divisions.test.ts`.
  **Evidence:** `docs/phase3-divisions.md` + `tasks/plan-phase3-divisions.md`; existing protected catch-all retained instead of creating a duplicate `/admin/divisi` page. Initial P3-01 run: **100/100 unit** (11 new division tests), **103/103 pgTAP**, real local Auth/RLS, admin browser CRUD/publish/order/highlight/confirmation, strict server validation, stale edit/delete guards, actual anonymous/non-admin/cross-origin action denial, 320/640/1440px + axe and exact post-CRUD public markup passed. Successful empty source does not resurrect fallback; unavailable source retains original static examples. Latest combined verification (including subsequent sections): **114/114 unit**, all production browser/public regression gates passed. **Human review pending.**

### P3-02 — Anggota Pengurus
- [x] **Members CRUD + optional photo + alt + ordering + published rendering.**
  Create/edit/delete; `name`, `role`, optional `photo_asset_id`, `status`, `sort_order`; photo alt from `assets.alt`; safe asset reference; required alt for informative photo; `alt=''` only decorative; optional photo; current placeholder fallback; don’t mark placeholders official; `member-photo-label` behavior verified; preserve member card markup + `Image` + grid + `sizes` + current fallback; section title/eyebrow/description/note/layout static; revalidate.
  **Acceptance:** admin add/edit/delete/reorder/publish/unpublish + upload/replace/remove photo; alt validated; only published; ordered; no draft/internal leak; no broken image; no visual change when content unchanged; no official claims.
  **Verification:** unit + RLS + upload + rendering + no-change + no-draft-leak; `pnpm lint`; `pnpm typecheck`; `pnpm build`; `pnpm test:ui`.
  **Dependencies:** P1-05; P1-04; P2. **Scope:** M.
  **Files likely touched:** `src/app/admin/pengurus/page.tsx`; `src/app/admin/pengurus/actions.ts`; `src/components/admin/MembersAdmin.tsx`; `src/components/home/MembersSection.tsx`; `tests/unit/members.test.ts`.
  **Evidence:** Shared strict editorial actions/forms + existing P2 widget; optional informative photo upload/select/replace/detach, correct asset alt, illustration label only on placeholder, stale guards, status/order/revalidation, negative Auth/RLS/action replay and dev/production browser verified. Static section note and original member markup/layout preserved. See `docs/phase3-completion.md`.

### Checkpoint P3-CP1 — Divisi + Anggota Pengurus
- [x] Tests + `pnpm lint` + `pnpm typecheck` + `pnpm build`.
- [x] No-change; no-draft-leak; order + status; public unchanged; no regression.
- [ ] Human review.

### P3-03 — Riset Terkini Mahasiswa
- [x] **Research CRUD + HTTPS/file CTA + optional cover + ordering + published rendering.**
  Create/edit/delete; `category`, `date` date-only valid, `title`, `description`, `author`, `action_label`, optional `link_url` **HTTPS only** or `file_asset_id` **PDF/slide/dokumen**, optional `cover_asset_id`, `status`, `sort_order`. Server validation + auth + RLS + safe projection. CTA active only when safe destination; no broken CTA; `action_label`; file terbit = version terunduh; optional cover rendered only if safe + layout-preserving; disabled appearance preserved when no destination; static **disclaimer** + section title + eyebrow + layout unchanged; no “Pratinjau konten” contradiction once safely replaced; revalidate.
  **Acceptance:** admin add/edit/delete/reorder/publish/unpublish; upload/replace/remove file + cover; HTTPS + file validation; no `javascript:`, `data:`, `http`, malformed URL; invalid date rejected; only published; ordered; no draft/internal leak; no invented content; no visual change when content unchanged.
  **Verification:** unit + RLS + upload + CTA + rendering + no-change + no-draft-leak; `pnpm lint`; `pnpm typecheck`; `pnpm build`; `pnpm test:ui`.
  **Dependencies:** P1-05; P1-04; P2. **Scope:** M.
  **Files likely touched:** `src/app/admin/riset/page.tsx`; `src/app/admin/riset/actions.ts`; `src/components/admin/ResearchAdmin.tsx`; `src/components/home/PublicationSection.tsx`; `tests/unit/research.test.ts`.
  **Evidence:** Real date/strict HTTPS/exclusive destination/file-kind validation; upload/replace/detach file + cover; browser verifies current downloaded PDF bytes after replacement, safe HTTPS CTA, inactive CTA when absent and no preview contradiction for active content. Static disclaimer and seeded disabled layout preserved. All production gates in `docs/phase3-completion.md` passed.

### P3-04 — Foto & Dokumentasi Kegiatan GIBEI
- [x] **Documentation CRUD + image + alt + optional caption + ordering + published rendering.**
  Create/edit/delete; `image_asset_id` or safe `image_path`; `image_asset_id` for new uploads; required `alt`; optional `caption`; `status`; `sort_order`. Preserve `id="kegiatan"`; eyebrow **Dokumentasi**; title **Foto & Dokumentasi Kegiatan GIBEI**; description; no event model; no title/description event fields; no registration; no `event-card` conversion. Public `EventsSection` renders `published` ordered; `<figure>` + `Image fill` + `sizes` + `object-cover` + `aspect-[4/3]` + `4/3`; optional caption only if safe + layout-preserving; current two images fallback; no caption = no visual change; revalidate.
  **Acceptance:** admin add/edit/delete/reorder/publish/unpublish + upload/replace/remove image; alt required; caption optional; safe source; no draft leak; only published; no event; no visual change when content unchanged; current docs can map.
  **Verification:** unit + RLS + upload + rendering + no-change + no-draft-leak; `pnpm lint`; `pnpm typecheck`; `pnpm build`; `pnpm test:ui`; verify actual event test baseline + `.event-card` vs `<figure>` mismatch without weakening.
  **Dependencies:** P1-05; P1-04; P2. **Scope:** M.
  **Files likely touched:** `src/app/admin/dokumentasi/page.tsx`; `src/app/admin/dokumentasi/actions.ts`; `src/components/admin/DocumentationAdmin.tsx`; `src/components/home/EventsSection.tsx`; `tests/unit/documentation.test.ts`.
  **Evidence:** Required upload/alt, safe legacy image preservation, image replacement, optional caption add/remove, required-image detach rejection, published/order/RLS/revalidation, no-change/no-draft-leak/empty and production browser verified. Browser explicitly asserts two seeded `figure`/`Image fill`/`object-cover` images and zero `.event-card`; no baseline test weakened or event model introduced.

### Checkpoint P3-CP2 — Riset + Dokumentasi
- [x] Tests + `pnpm lint` + `pnpm typecheck` + `pnpm build`.
- [x] No-change; no-draft-leak; disclaimer + section titles/layout static; no broken CTA; no event.
- [ ] Human review.

## Phase 4 — Cross-section + final quality

**Keputusan pengguna setelah PR #91:** Urutan tetap disimpan per konten dengan
`updated_at` sebagai pemeriksaan versi dan secondary sort ID; tidak menambahkan
bulk reorder transaction. Strategy melakukan publikasi melalui Riset dengan satu
admin aktif, bukan role baru. Audit/panduan tidak mengubah alur tersebut.

- [x] **P4-01 Cross-section contract + draft/published + order + validation + revalidation + safe rendering.**
  Confirm shared server validation; no mass assignment; only admin can set `status` + `sort_order`; server-controlled `id`, `created_at`, `updated_at`, `owner_admin_id`, `is_public`, `storage_path`, etc.; no `review`; no extra roles; `PublishStatus` only `draft|published`; `sort_order` integer + per-record version-checked update + deterministic secondary ID; no bulk reorder transaction (keputusan pengguna); `updated_at`; `revalidatePath('/')`; safe public projections; no draft leak; safe fallback matching approved DB empty/unavailable policy; no accidental overwrite of admin-published content; no-change; all four sections; other sections + section titles + layout static.
  **Acceptance:** cross-section tests prove draft→published, publish/unpublish, edit, delete, reorder, asset replace trigger revalidation; invalid fields rejected; no forbidden keys; no role escalation; no mass assignment; only published rendered; safe fallback; no visual regression.
  **Verification:** `node --test "tests/unit/*.test.ts"`; targeted Playwright; `pnpm lint`; `pnpm typecheck`; `pnpm build`; `pnpm test:ui`.
  **Dependencies:** P3-01; P3-02; P3-03; P3-04. **Scope:** M.
  **Files likely touched:** `src/lib/admin/contracts.ts`; `src/lib/admin/validation.ts`; `tests/unit`; `tests/browser`.
  **Bukti audit:** 124 unit, API/RLS dan production browser empat menu/artikel,
  stale guards, invalidasi/aset, empty/no-draft-leak, keyboard/responsive/axe
  serta full homepage lulus. Typecheck lulus; build publikasi dipakai ulang
  setelah kecocokan seluruh source app/package/lock/config dengan merge
  diverifikasi (hanya CRLF/LF diabaikan). Tidak ada kode/UI baru atau tes
  dilemahkan. Temuan SEC-01–03 ditindaklanjuti pada hardening lokal di bawah;
  persyaratan hosted dan penerimaan akhir tetap terpisah.

- [x] **P4-02 Security + authorization + hardening + a11y + responsive + full regression (lokal).**
  Apply security hardening: auth on every page + mutation + route + RLS; no service-role client; no secrets; server validation; injection + XSS + CSRF; safe upload + signature + size + MIME + name + alt; safe delete; no private/draft leak; no own crypto; no mass assignment; no open redirects except verified HTTPS CTA; rate-limit verification if available; no weakening checks. Admin + public accessibility + keyboard + focus + labels + error/success + confirmation; responsive 320px + wider + 200% zoom; public no-change + no regressions + existing test baseline.
  **Acceptance:** negative auth + RLS + upload + injection + XSS + CSRF + secrets + least privilege tests; a11y + responsive admin + public; no test weakened; no check disabled; honest report of anything unverified.
  **Verification:** `pnpm lint`; `pnpm typecheck`; `pnpm build`; `node --test "tests/unit/*.test.ts"`; `pnpm test:ui`; targeted security tests; `supabase test db`; secret scan; `git diff`; `git status`.
  **Dependencies:** P1; P2; P4-01. **Scope:** M.
  **Files likely touched:** `src/lib/admin`; `src/app/admin`; `src/app/api`; `tests/unit`; `tests/browser`. *(Verification checkpoint; avoid task >5 actual files.)*
  **Audit dan tindak lanjut:** setelah audit SEC-01–03, pengguna mengizinkan
  seluruh hardening lokal. Header/CSP nonce, cookie HttpOnly server-only,
  parser login ketat dan hook account cooldown PostgreSQL diimplementasikan.
  SQL kini 146 assertion; recovery lokal/expiry/replay/cooldown concurrent dan
  lintas proses lulus. Runtime production header/cookie/refresh/logout/CSP
  lulus; seluruh regresi serial dan outage/retry final lulus. Fresh-context
  review tidak menemukan masalah konkret; lintas model dilewati atas pilihan
  pengguna. Detail: `docs/phase4-hardening.md`.
  Hosted hook mensyaratkan Teams/Enterprise; aktivasi, HTTPS/CDN/SMTP belum diterapkan.

- [x] **P4-03 Admin guide + safe one-admin bootstrap + reset + seed + env + conflicts + revalidation (lokal; batas hosted dilaporkan).**
  Clean start; `.env` placeholders only; isolated migration; `supabase db reset`; safe seed; create one Supabase Auth admin + `admins` row **without password in repo/log**; verify no other active admin; password reset owner + process; reset/revalidate; login/logout; per-section guide incl Dokumentasi; upload + alt + caption; link/file for research; draft/published; order; replace/delete; safe backup/restore; conflicts vs older untracked + rebuild-v2 + PRD; don’t modify old plans; no remote/production apply; no secrets.
  **Acceptance:** another admin can follow docs; no secret; safe account creation; reset; seed; migration; env; revalidation; per-section; out-of-scope; honest verification status; no claims runtime DB checked without evidence.
  **Verification:** docs checklist; clean isolated `supabase db reset` + `supabase db reset` rerun; `pnpm lint`; `pnpm typecheck`; `pnpm build`.
  **Dependencies:** P4-01; P4-02. **Scope:** S.
  **Files likely touched:** `docs/admin-dashboard.md`; `.env.example`; `README.md`. *(SQL safe bootstrap as appendix in docs, not secret; don’t overwrite migration.)*
  **Bukti:** panduan empat menu, Urutan, artikel, aset, invalidasi,
  bootstrap UUID berpengaman, password/recovery, backup/restore dan konflik
  ditulis. Fresh stack terpisah pada port 55521/55522: reset+146 SQL untuk lima
  migrasi diulang dua kali; SQL bootstrap yang diekstrak dari panduan diuji menerima owner yang
  sama, menolak UUID tidak ada/admin kedua, lalu rollback seluruh fixture.
  Email recovery capture lokal, expiry/replay/password baru dan penolakan password
  lama diuji lewat provider sungguhan; email/restore hosted belum diuji. Stack review
  55421/55422 tidak di-reset; migrasi tambahan diterapkan lokal tanpa mengubah konten/admin.

- [x] **P4-04 Final full verification + code review + scope audit + honest report (lokal).**
  Run full relevant checks against current code; inspect diff; verify no orthogonal changes; no test weakened; no generated `next-env.d.ts` change included unless separately agreed; no secrets; no remote; no production; no public change; all acceptance criteria; conflicts; what ran + what didn’t + failures + unverified runtime/DB + environment limitations. Use `code-review-and-quality`, `security-and-hardening`, `frontend-ui-engineering`, `api-and-interface-design`, `test-driven-development`, `doubt-driven-development`.
  **Acceptance:** full verification passes in available env; if check cannot run, exact reason + what remains unverified; no false “done”; plan/spec updated if decisions change; user review.
  **Verification:** `pnpm lint`; `pnpm typecheck`; `pnpm build`; `node --test "tests/unit/*.test.ts"`; `pnpm test:ui`; relevant Supabase tests; `git diff --check`; `git status`.
  **Dependencies:** P4-01; P4-02; P4-03. **Scope:** M.
  **Files likely touched:** None up front; inspect `git diff` + `git status`; any fix requires a specific verified task, not an unscoped rewrite.

### Checkpoint P4-CP / Final
- [x] All local acceptance criteria met; hosted/deployment limitations explicitly reported unverified.
- [x] Four sections complete; scope discipline; no test weakened; no regressions; public layout/content unchanged; one admin; no review queue.
- [ ] Full checks + human review.
