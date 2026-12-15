# Phase 2 asset review — 2026-12-15

## Scope and verdict

Reviewed `fix/phase2-adversarial-review`, including its earlier fixes and integration
of local `main` (`47a6d74`). The lifecycle migration was applied and reset-tested
only on the approved disposable Supabase stack. No remote database, `.env.local`,
public UI, or Phase 3 changes. Dev-toolchain transitive dependencies were updated
within their existing declared ranges.

**Verdict: ready for human merge review.** Path takeover and durable cleanup
findings below are resolved and verified locally. Human checkpoints remain open;
this is not approval to migrate a remote database or begin Phase 3.

## Fixed in this review

1. **High — unbounded multipart consumption.** POST and PUT called `formData()`
   before checking actual total bytes. Missing or false `Content-Length` bypassed
   the precheck. `asset-request.ts` now counts stream bytes before multipart
   parsing, cancels input above 20 MiB + 64 KiB, and returns 413. The individual
   5 MiB image / 20 MiB document limits remain unchanged. Valid declared length
   must match the consumed bytes; authentication still precedes body consumption.
2. **Required — imprecise media-type validation.** Prefix matching accepted
   `multipart/form-data-extra` into the parser. Native `MIMEType` parsing now
   requires the exact media type and a valid 1–70-character multipart boundary.
3. **Required — multiple published references caused false 404s.**
   `hasPublishedReference()` used `maybeSingle()` without limiting its result.
   Two referencing rows produced a PostgREST singular-result error. Each
   existence query now uses `limit(1)` while retaining its published filter.
4. **Required — disguised filenames.** Unicode format characters outside the
   earlier small normalization list could hide inner extensions or reorder
   the displayed filename. Upload validation now rejects Unicode `Cf` characters
   anywhere in a filename, including bidi controls, word joiners, and soft hyphens.
5. **Required — framework buffer below the approved file size.** Next.js proxy
   defaults to a 10 MB body buffer and can pass only a partial body above that
   limit. `next.config.mjs` now sets `experimental.proxyClientMaxBodySize` to
   21 MiB, above the route's 20 MiB + 64 KiB cap. Configuration and maximum-size
   PDF handler tests pass. Source: installed Next.js
   `dist/docs/01-app/03-api-reference/05-config/01-next-config-js/proxyClientMaxBodySize.md`.
   A real authenticated 20 MiB PDF-signature fixture passed through Next.js proxy,
   the upload route and Storage, then was deleted through the route.
6. **Required — Next.js URL normalization broke strict local origin checks.**
   `skipProxyUrlNormalize: true` preserves the request's actual authority instead
   of normalizing `127.0.0.1` to `localhost`. Scheme/origin checking remains strict;
   forwarded host headers are not trusted. Actual HTTP tests verify same-origin
   success and cross-origin denial. Empty POST streams supplied by Next.js are
   accepted without permitting nonempty client job bodies.

Five regression tests failed before their implementation changes. Additional tests
cover valid quoted boundaries, malformed/truncated bodies, declared-length
mismatch, duplicate/unknown fields, and authentication before body reads.
The multipart parser still buffers a capped payload; this is not a zero-copy
parser, a concurrency quota, or a network/proxy-level size/time limit.

## Resolved lifecycle findings

### Resolved — path ownership during Storage cleanup

The old read/check/remove sequence allowed a second metadata row to acquire
the old path immediately before Storage removal. A real local regression first
failed with that takeover and now passes. Permanent reservations in
`asset_object_lifecycle` serialize path ownership through their primary key.
The metadata trigger adopts a pending upload or registers a fresh path, then
retires the old path in the same transaction. Retired paths cannot be reused,
including by the original owner or by direct authenticated metadata writes.
Storage RLS denies active-object deletion, retired-path insertion, and direct
object moves/overwrites. Application replacements insert fresh objects instead.
A Storage INSERT trigger holds a shared reservation lock until commit, so an
already in-flight insert cannot arrive after retirement and acknowledgement.

Existing foreign keys with `ON DELETE RESTRICT` already protect the four
ID-based member/research/documentation references during metadata deletion.
The current `documentation.image_path` constraint rejects bare Storage paths;
the application-level raw-path test alone does not prove that particular race
is reachable on the migrated database.

This is not a cross-system atomic transaction. Safety comes from permanently
retiring the path before deletion, rather than holding a database lock across
Storage HTTP. PostgreSQL superuser/manual maintenance remains outside this
application safety boundary.

### Resolved — durable recovery after partial failures and process restart

Every app upload reserves its path before Storage is written. Abandoned pending
uploads have a one-hour lease. Replacement/deletion retires paths transactionally;
retired paths with `cleaned_at = null` form a durable retry queue. Completion is
acknowledged only after Storage absence is verified and the database agrees.
`POST /api/admin/assets/cleanup` retries at most ten objects, first retiring at
most ten expired uploads. It is admin-only, rejects client-controlled jobs,
returns counts only, and fairly prioritizes jobs by last attempt time.
The integration test injects failed replacement/deletion cleanup, launches a new
Node process, verifies retry and persisted acknowledgements, and confirms active
and unexpired uploads are untouched. Retry is explicit, not a new background cron.
Cache revalidation failures remain explicit partial outcomes; this object queue
does not claim to persist cache revalidation jobs.

### Verified — real authenticated Supabase scenarios

Docker and the checksum-verified CLI 3.6.0 run the isolated stack at
`http://127.0.0.1:55421`. Fresh reset + all migrations + pgTAP passed **103/103**.
Admin/non-admin accounts sign in through real Auth without a service-role key.
Actual Storage tests cover private/draft/published access, exact PNG/PDF bytes,
replacement, deletion, fault injection, path takeover, direct move/deletion
denial, concurrent replacements, and fresh-process recovery. Next.js HTTP tests
also cover SSR cookies, admin/non-admin/anonymous, CSRF, body validation, and
20 MiB upload/delete. Account files and keys remain in ignored `.tools/`.

### FYI — intentional contracts and limits

- New uploads/replacements require nonblank alt text. Legacy/decorative reads,
  including the existing PDF fixture, retain blank-alt compatibility. This
  review does not silently tighten the read contract or change its tests.
- Content validation checks signatures, MIME, extension, and size; it is not
  full image/Office/PDF parsing, malware scanning, or active-content removal.
- `AssetUpload` remains unmounted in production admin sections. Its prior mock
  browser verification is not a real Supabase end-to-end test. Metadata prop
  synchronization and in-flight consumer changes need coverage before Phase 3.

## Verification

| Check | Result |
| --- | --- |
| Node 24.22.1 full unit suite | **89/89 passed**, no skipped tests |
| Fresh local reset + pgTAP | **103/103 passed** |
| Local Auth/Storage integration + path race + fresh-process recovery | Passed |
| Actual Next HTTP cleanup and maximum-size upload/delete | Passed |
| `pnpm typecheck` | Passed |
| `pnpm build` | Passed |
| `pnpm lint` (entire repo) | Passed, zero warnings; only generated `.github/modernize/.runtime/` excluded alongside existing build/tool outputs; source and tests remain linted |
| `pnpm test:ui` against production build | Passed: responsive, keyboard, axe, no browser errors or bad responses |
| `pnpm audit --prod` | No known vulnerabilities |
| `pnpm audit` | No known vulnerabilities after updating cross-spawn to 7.1.2 and typescript-eslint to 8.76.0 (minimatch 11.0.13), within existing dependency ranges |
| `git diff --check` | Passed |

Public browser tests verify no public regression; separate integration tests
verify authenticated asset mutations. No tests or lint rules were disabled.
P1/P2 human checkpoints remain open; Phase 3 has not started.
See `docs/phase2-recovery.md` for deployment order, retry usage and test commands.
