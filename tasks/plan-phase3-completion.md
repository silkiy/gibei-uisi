# Complete Phase 3

User authorized completing P3-02 through P3-04 after the verified Divisi slice.
Keep the current branch/work and unrelated `docs/panduan-memahami-project.md`.
No remote writes, `.env.local` changes, new roles, events or public admin links.

## Increments (each at most five implementation/test files)

1. [x] Shared strict editorial input validation + tests: member, research,
   documentation. Whitelists, real dates, HTTPS, safe asset IDs, legacy images.
2. [x] Authenticated CRUD + safe asset references + stale-edit guards; public
   anonymous projections with successful-empty vs unavailable fallback.
3. [x] Pengurus form + optional photo selection/upload/replace/detach; public
   cards preserve placeholder behavior, alt and layout. Verify before expanding.
4. [x] Riset form + safe HTTPS/file CTA + optional cover. Preserve educational
   disclaimer and disabled appearance; remove preview contradiction for real CTA.
5. [x] Dokumentasi form + required image/alt + optional caption. Preserve figure,
   aspect ratio, Image fill/sizes/object-cover and static text. No event model.
6. [x] Local real Auth/RLS/Storage integration, all-section browser CRUD,
   assets/CTA/status/order/empty/no-change, responsive/axe, public regression,
   unit/lint/typecheck/build/audit and review.
7. [x] Update authoritative checklist/evidence. Human P3-CP1/P3-CP2 review stays
   open; do not begin Phase 4 or apply a remote migration.

## Decisions

- Reuse existing schema, RLS, asset endpoints and upload widget.
- New documentation requires an uploaded image. Existing two safe static image
  paths remain editable without replacing their image.
- Informative attached images require nonblank alt; no new decorative-image mode.
- Research uses either HTTPS or an uploaded PDF/slide/document, never both.
  Destination is optional; absent destination keeps the disabled CTA.
- Each row's order is edited atomically; ties use ID. No multirow swap operation.
- Public reads use anonymous clients, explicit published filters and safe
  projection. Empty stays empty; unavailable source uses original examples.
- Content deletion/detachment does not silently delete shared assets. Remove
  references and save first, then explicitly delete unused assets through P2.

## Verified

114/114 unit tests; 103/103 existing pgTAP; real local Auth/RLS/Storage;
all four production admin/browser CRUD/status/order flows, asset replacement and
detach, current PDF bytes, safe HTTPS/disabled CTA, captions, stale guards,
anonymous/non-admin/cross-origin Server Action denial, admin + changed-public
section responsive/axe checks, no-change/no-draft-leak/empty; full public
production regression; real API-unavailable fallback; build/typecheck/lint/audit.
See `docs/phase3-completion.md` for details and the outside-scope header-a11y
observation. User subsequently authorized local commits, one file per commit;
no push/merge or Phase 4 implementation.
