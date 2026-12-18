# Implementation Plan: Admin Dashboard Landing Page (Approved Spec v2)

## Overview

Implementasi admin dashboard **satu admin** untuk konten + aset **Divisi**, **Anggota Pengurus**, **Riset Terkini Mahasiswa**, dan **Foto & Dokumentasi Kegiatan GIBEI**. Konten dapat diubah tanpa edit kode; tampilan + markup publik + judul/layout + section lain tetap sama. Backend **Supabase**; workflow **draft→published**; tidak ada antrean review.

**Source spec:** `tasks/spec-admin-dashboard.md` (user approved).
**This plan:** `tasks/plan-admin-dashboard-v2.md`.
**Task list:** `tasks/todo-admin-dashboard-v2.md`.
**Status terkini:** P1–P3 dan artikel publikasi sudah digabung hingga PR #91
(`a05a3d7`). Engineering/verifikasi lokal Fase 4 selesai, termasuk hardening yang
diizinkan pengguna; hasil di `docs/phase4-admin-audit.md` dan
`docs/phase4-hardening.md`. Human acceptance akhir dan deployment tetap terpisah.
**Do not overwrite:** existing untracked `tasks/plan-admin-dashboard.md`, `tasks/todo-admin-dashboard.md`, `src/lib/admin`, `supabase`, `tests/unit`, `next-env.d.ts`. Reconcile, don’t assume verified. No remote/production DB; no secrets.

## Historical repo facts (inspection saat rencana awal)

- Next.js `16.4.6`; React `19.3.1`; TypeScript `5.9.3`; Tailwind `4.3.3`; pnpm `10.24.0`; Node `24.22.1`.
- App Router; public `src/app/page.tsx`; currently `Hero`, `About`, `Divisions`, `Members`, `Publication`, `Events`, `Recruitment`, `Contact`, `Partners`, `SiteHeader`, `SiteFooter`.
- Public source components are static:
  - `src/components/home/DivisionsSection.tsx`: 8 hardcoded divisions; `IconName`; hardcoded `highlight` for `Strategy`; `id="divisi"`.
  - `src/components/home/MembersSection.tsx`: 4 placeholder members; shared `/images/gibei-mark.jpg`; `id="pengurus"`.
  - `src/components/home/PublicationSection.tsx`: 3 hardcoded research items; disabled CTAs; static disclaimer; `id="publikasi"`.
  - `src/components/home/EventsSection.tsx`: 2 hardcoded images; `<figure>` + `Image fill` + `object-cover` + `aspect-[4/3]`; `id="kegiatan"`.
- `src/lib/supabase/client.ts` currently uses `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; no admin/server session yet.
- Existing **untracked scaffolding**: `src/lib/admin/{contracts,validation,seed}.ts`; `supabase/migrations/20261205000000_admin_dashboard.sql`; `tests/unit/admin-validation.test.ts`. Must inspect + reconcile; **not proof implementation works**.
- **Conflicts in scaffolding:** `contracts.ts` + migration comments say **3 admins**; user confirmation is **one admin**. Existing draft says `review` conflicts in older docs; current spec says no review. Existing contracts + migration target same scope but need verification. Existing older `tasks/plan-admin-dashboard.md` + `todo-admin-dashboard.md` remain unchanged.
- Existing browser test `tests/browser/beranda.mjs` checks `.event-card` count `2`, but `EventsSection` appears to render `<figure>`, and `.event-card` CSS exists without a component match in `src`. Code inspection suggests a baseline mismatch; **must verify baseline**, not weaken test.
- Current `.env.example` says no env; safe placeholders can be added; `.env.local` must never be read/copied/logged.
- Relevant installed Next docs read: `node_modules/next/dist/docs/01-app/02-guides/server-actions.md`, `authentication.md`, `how-revalidation-works.md`. Before code, read `data-security.md`, `forms.md`, `mutating-data`, cache/revalidation + Route Handler + image + deployment docs relevant to changed APIs. AGENTS.md requires checking Next 16 docs.
- Public `docs/technical/beranda-ui.md`, `docs/rebuild-v2.md`, PRD, older tasks conflict on broader scope; **do not modify them** unless separately requested. Latest approved spec wins.

## Architecture Decisions

1. **Keep public rendering, change data source only.** Preserve current markup/layout, class names, anchors, image `fill`, `4/3`, `object-cover`, ordering of sections, headings, eyebrows, static description/disclaimer, and no-change visuals. Four components accept typed safe data; source changes from hardcoded arrays to `published` Supabase reads + approved fallback.
2. **Server Components + protected Server Actions/Route Handlers.** No client DB; no `service_role`; no arbitrary HTML; no secrets. Every admin page, layout, action, route, upload, delete, reorder, publish operation re-checks server-side `requireAdmin()` + input validation; RLS independently denies anonymous/non-admin. Render-time hiding is insufficient.
3. **One active admin.** Supabase Auth + `public.admins(user_id,is_active,created_at)`; at most one active admin; no public signup; no role hierarchy; no service-role client. Admin bootstrap + password reset documented without passwords in repo. `is_admin()` checks `auth.uid()` + `is_active`; secure `search_path`.
4. **Supabase PostgreSQL schema.** `divisions`, `members`, `research`, `documentation`, `assets`, `admins`. No `events`. Common `status`, `sort_order`, `created_at`, `updated_at`; `draft|published`; deterministic `sort_order` + secondary key; server-controlled ownership + timestamps. Preserve existing section titles/layout outside DB.
5. **Content fields.**
   - `divisions`: `title`, `description`, `icon`, `highlight`, `status`, `sort_order`.
   - `members`: `name`, `role`, `photo_asset_id`, `status`, `sort_order`; photo alt from `assets.alt`; optional photo; current placeholder remains when absent; no official claims.
   - `research`: `category`, `date`, `title`, `description`, `author`, `action_label`, `link_url`, `file_asset_id`, `cover_asset_id`, `status`, `sort_order`; optional `link_url` only safe HTTPS; optional PDF/slide/document; optional cover; date-only; no broken CTA; static disclaimer.
   - `documentation`: `image_asset_id` + safe `image_path` fallback, `alt`, `caption`, `status`, `sort_order`; required alt for informative image; optional caption; current static images preserved when unset.
6. **Assets.** `assets` metadata + private Supabase Storage bucket; kinds `image|pdf|slide|document`; allowed MIME verified from **content signature + server metadata + server limits**, not client claims; conservative size; safe random server names; no SVG/HTML/executable; no path traversal; no public raw dir. Public serving requires `published` references + safe `published` assets; admin serving requires `is_admin`. Safe delete checks `members.photo_asset_id`, `research.file_asset_id`, `research.cover_asset_id`, `documentation.image_asset_id`, and storage references before removing DB + object. Partial uploads cleaned up. `is_public` + storage policy + application checks are defense in depth; verify exact Supabase policy.
7. **Validation + safe projection.** Reuse + correct `src/lib/admin/validation.ts`; strict per-action allowlists, not blind application of `FORBIDDEN_INPUT_KEYS`. Reject unknown keys, client `id`, ownership, `created_at`, `updated_at`, `is_admin`, `owner_admin_id`, `is_public`, section title/layout fields, admin-role injection, etc.; `isSafeHttpsUrl`; `isValidDateOnly`; `isSafeStoragePath`; `isAllowedAssetMime`; length limits; nullable checks. **Conflict:** current `FORBIDDEN_INPUT_KEYS` contains `role` + `status`, but `members.role` is required content, admin `role` is not allowed, `status` + `sort_order` are explicitly admin-set, and `members` does not use `role` for admin access. Reconcile rather than rejecting required member `role` or allowing admin escalation. Public DTOs omit `status`, `created_at`, `updated_at`, `owner_admin_id`, storage internals, admin/draft fields; include `sort_order` only if rendering needs it; include `alt` where rendering needs it. No raw DB records returned.
8. **Workflow + revalidation.** Create/edit/delete/reorder/upload/replace/publish/unpublish mutations return safe errors + success; `updated_at` maintained; no review; no scheduled publishing; after every mutation `revalidatePath('/')` (verified Next 16 API); no-change checks; `published` rendering ordered `sort_order`, then `id` or `created_at`; `draft` not queried publicly; no draft leak; safe static fallback only according to approved `DB empty/unavailable` policy; no accidental removal of admin-published content.
9. **Admin UX.** `/admin` protected; `/admin/login`; logout; `/admin/divisi`, `/admin/pengurus`, `/admin/riset`, `/admin/dokumentasi`; four nav; list/form; create/edit/delete/reorder; status; `sort_order`; validation; required alt; optional caption; asset upload/replace; error/success; confirmation for destructive delete; keyboard; labels; focus; responsive 320px+; no public admin link required; no redesign public page. `/admin` home shows four sections + short status; public unchanged.
10. **Seed.** Reversible; labeled **Contoh / data contoh — bukan konten resmi**; reproduce current content when possible: 8 Divisi incl Strategy `highlight`; 4 member placeholders not official; current research examples not official; current two documentation images not official; verify seed content vs current components + `src/lib/admin/seed.ts`. No invented official content; no remote seed. Static fallback remains until safe published replacement. Existing static content not deleted in first slice.
11. **Isolation.** New migration reversible; inspect `supabase_migrations.schema_migrations` before applying in isolated DB; don’t apply stale + corrected drafts together; no reset old DB; no remote; no CI change; no new dependency except verified `@supabase/ssr` (+ separate approval + source verification); file-type/schema packages only after separate approval; no custom crypto.

## Dependency Graph

```text
Verify Next 16 + Supabase source + repo conflicts
    ├── reconcile contracts + validation + existing untracked scaffolding
    └── add verified Supabase SSR + safe env placeholders
            ↓
Single-admin auth + server session + requireAdmin
            ↓
Reversible schema + one-admin + RLS + seed
            ↓
Private asset storage + serving + upload + safe replace/delete
            ↓
Shared safe data projections + revalidation
            ├── Divisi vertical slice
            ├── Anggota Pengurus vertical slice
            ├── Riset Terkini Mahasiswa vertical slice
            └── Foto & Dokumentasi Kegiatan GIBEI vertical slice
            ↓
Cross-section draft/published + ordering + validation + no-draft-leak + no-change
            ↓
Security + a11y + responsive + regression + conflicts
            ↓
Admin guide + safe one-admin bootstrap + reset + env + verification report
```

## Phases + Checkpoints

### Phase 1 — Foundation
- Verify sources; reconcile contracts; add auth; schema + RLS + seed; protected admin shell.
- **Checkpoint:** relevant unit tests; `pnpm lint`; `pnpm typecheck`; `pnpm build`; anonymous + non-admin denial; RLS negative; admin login/logout; no secrets; isolated `supabase db reset` if available; human review.

### Phase 2 — Assets
- Private bucket + safe serving; upload + validation; safe replace/delete; published-only public access.
- **Checkpoint:** valid + invalid + oversized + MIME-spoofed + SVG/HTML/exec + path tests; referenced safe delete; anonymous no private; partial cleanup; `pnpm lint`, `pnpm typecheck`, `pnpm build`; human review.

### Phase 3 — Four vertical slices
- Schema + safe seed + admin CRUD + assets + public `published` rendering + revalidation + negative + no-draft-leak + no-change + order per section.
- **Checkpoint after Divisi + Anggota Pengurus:** tests + build + lint/typecheck + public unchanged + human review.
- **Checkpoint after Riset + Dokumentasi:** tests + build + lint/typecheck + public unchanged + human review.

### Phase 4 — Cross-section + final quality
- Confirm draft/published + `sort_order` + validation + no mass assignment + revalidation + safe fallback + no-change + no regressions; security; a11y + responsive; docs; full verification; human review.

#### Rekonsiliasi Fase 4 setelah PR #91

- Pengguna menyetujui mempertahankan **Urutan per konten**, optimistic concurrency
  via `updated_at`, dan `(sort_order,id)` untuk urutan deterministik.
  Tidak ada bulk reorder transaction/drag-and-drop baru. Frasa transaksi reorder
  pada checklist lama diganti dengan keputusan ini, bukan diklaim terimplementasi.
- Strategy melakukan publikasi secara organisasi melalui menu Riset; tetap satu
  admin aktif dan empat menu, tanpa permission atau model divisi-auth baru.
- Artikel plain text dan internal CTA mengikuti spec/plan publikasi yang sudah
  disetujui; uraian field dan CTA pada bagian historis di atas bukan pembatalannya.
- Audit awal melaporkan header halaman, default cookie SSR dan throttling/recovery.
  Pengguna kemudian meminta seluruh hardening lokal dibereskan: header/CSP nonce,
  cookie HttpOnly server-only dan hook account cooldown sudah diimplementasikan.
  Keputusan, tradeoff serta verifikasi: `docs/phase4-hardening.md`.
  Hosted/TLS/CDN/SMTP tetap tidak boleh diklaim selesai tanpa deployment berizin.
- Reset bersih hanya pada stack disposable baru; jangan reset stack review
  dengan akun operator atau data lama. Panduan: `docs/admin-dashboard.md`.

## Risks + Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Existing untracked scaffolding conflicts: **3 admins**, stale comments, stale draft migration, older `review` requirements | High | Latest approved spec = **one admin** + no review + four sections; reconcile in isolated tasks; don’t overwrite/delete user files; don’t silently cancel rebuild-v2; inspect applied migrations before DB work |
| Supabase not configured; no isolated target; `@supabase/ssr` not installed | High | Verify env names without printing secrets; add dependency only after approval + official source; test local/isolated only; no remote apply; no runtime DB claims without evidence |
| RLS / authorization holes; `service_role` leakage; mass assignment; injection; XSS | High | `requireAdmin` on every entry point; RLS + check policies; `security definer` secure search_path; server validation + allowlists; no service role in client; no dangerous HTML; negative tests + hardening review |
| Unsafe uploads; MIME spoofing; SVG/HTML/executable; oversized; unsafe paths; orphaned objects | High | Server signature + MIME + size + safe names; private storage; per-kind limits pending confirmation; partial cleanup; reference checks; no SVG; test rejection |
| Safe delete removes referenced asset or leaves orphan | Medium/High | Check all FK references + storage paths; transactional order; safe replacement; test referenced + unreferenced + partial failure |
| Public rendering changes markup/visuals; static no-change fails; draft leaks; broken CTA; caption/cover/image changes | Medium | Preserve markup + styles + static fallback; render optional only when safe; only `published`; test byte/structure no-change + visual/a11y + disabled vs active CTA + layout |
| Stale cache after mutation | Medium | Verified `revalidatePath('/')`; test publish/unpublish/edit/delete/reorder/asset replace; check RSC + HTML refresh |
| Static fallback overrides admin `published` content or shows stale content when DB reachable + empty | Medium | Distinguish DB unavailable vs reachable empty; apply approved fallback policy; test empty + published + unpublished; don’t accidentally restore removed static content |
| Baseline test `.event-card` vs `<figure>` mismatch; current public tests may fail before changes | Medium | Run + record baseline; inspect actual markup; don’t weaken tests; fix test only if it is incorrect while preserving actual contract; no scope creep unless baseline blocks verification |
| `IconName`, schema field types, `Public*` projections, current content mismatch | Medium | Validate `icon` against existing `Icon` keys; reconcile `contracts.ts`; diff current hardcoded content + `seed.ts`; typecheck; no `any` |
| `research` CTA + `link_url` + `file_asset_id` conflict; no currently active CTA | Medium | Require safe destination before active CTA; preserve disabled appearance when no link/file; verify no broken CTA + published file permission |
| Next 16 + Supabase SSR version/API drift | Medium | Source-driven verification; read installed Next docs; verify provider official docs + version; no memory-based code |
| Accessibility + responsive regressions | Medium | Reuse current patterns; labels + focus + keyboard + confirmation; axe + Playwright + 320px + wider + keyboard + zoom; no disabled checks |
| Content + asset provenance not confirmed | Medium | Keep contoh/placeholder labels; don’t claim official; don’t invent; confirm official replacements separately; safe delete only with owner permission |
| Scope creep | Medium | Enforce in/out scope; no event model; no other sections; no roles/review; no redesign; no extra features; stop + ask before expanding |

## Source References for Implementation Tasks

- Approved spec: `tasks/spec-admin-dashboard.md`
- Components: `src/components/home/{DivisionsSection,MembersSection,PublicationSection,EventsSection}.tsx`
- Shared icons: `src/components/site/Icon.tsx`
- Existing admin contracts: `src/lib/admin/contracts.ts`; validation `validation.ts`; seed `seed.ts`
- Supabase current client `src/lib/supabase/client.ts`
- Public page `src/app/page.tsx`; layout `src/app/layout.tsx`
- Current tests `tests/unit/admin-validation.test.ts`; `tests/browser/beranda.mjs`; `package.json`
- Installed Next docs root `node_modules/next/dist/docs/01-app/`; relevant guides under `02-guides/`; API reference `03-api-reference/`
- Supabase official docs + package version verification for SSR + Storage + RLS + Auth; no secrets
