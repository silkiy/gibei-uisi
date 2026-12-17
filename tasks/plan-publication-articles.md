# Plan: Halaman detail publikasi

**Status:** disetujui pengguna; A1–A8 selesai dan terverifikasi lokal.
Siap review/merge pengguna; human acceptance tetap terpisah.
**Spec:** `tasks/spec-publication-articles.md`.
**Checklist:** `tasks/todo-publication-articles.md`.

Gunakan file feature-specific karena `tasks/plan.md` dan `tasks/todo.md` sudah
berisi pekerjaan lain. Jangan menimpa dokumen lama/checklist pengguna.

## Dependency dan keputusan

```text
Persetujuan URL/body/kompatibilitas
  → migrasi additive + test constraints/RLS
  → kontrak body + admin save/load
  → pembacaan detail published + route
  → CTA internal + lampiran di detail
  → invalidasi konten/aset
  → regresi + panduan + human review
  → P4-01
```

Semua pekerjaan serial; tidak ada delegation atau parallel agent. Pemeriksaan
independen boleh paralel, tetapi test yang memutasi data lokal dijalankan serial.
Setiap task maksimal lima file aktual; pecah lagi bila hasil inspeksi melampaui.

## Slices

### A1 — Kontrak SQL yang kompatibel (M, 3 file)
- Tambah migrasi nullable `article_body` dengan batas/constraint dan rollback
  tertulis; test upgrade data existing dan test RLS/constraint.
- Acceptance: row published lama tetap valid tanpa body; panjang/tipe/kosong
  di DB sesuai spec; role yang tidak berwenang tidak dapat menulis.
- Verify: test SQL merah sebelum migration; apply lokal non-destructive, pgTAP;
  rollback/reapply hanya database disposable terpisah.
- Files: satu migrasi baru, `supabase/tests/research_articles.sql`,
  `docs/publication-articles-migration.md`. Dependency: approval.
- Evidence: test RED before schema, 131/131 pgTAP after local migration;
  separate disposable DB rollback/reapply, legacy/Auth/admin hashes unchanged.
  See `docs/publication-articles-migration.md` for exact verification limits.

### A2 — Penyimpanan body lewat menu Riset (M, ≤5 file)
- Reuse helper mutasi dan CAS; extend allowlist/normalisasi body dan DTO admin;
  textarea body serta helper text; field lain/asset UI tetap.
- Acceptance: admin create/edit body works; invalid fields rejected; failed/
  stale form preserves input. Pengurus/Dokumentasi input tidak menerima body.
- Verify: targeted unit + build/typecheck; browser draft create/edit save/load.
- Files: `contracts.ts`, `editorial-validation.ts`, `ResearchEditor.tsx`,
  existing validation unit test, `tests/integration/research-article-admin.mjs`.
  Dependency: A1. Jika DTO helper membutuhkan file ke-6, pecah task dahulu.

### Checkpoint C1
- Migration applied only locally; admin body path verified; old content intact.
- Review schema/contract decisions before public activation.

### A3 — Detail published yang aman (M, ≤5 file)
- Detail reader terpisah, explicit published + anonymous client, safe DTO;
  body tidak dimuat oleh query kartu.
- Acceptance: real record detail data; no draft/body/metadata leaks; missing
  berbeda dari unavailable. Unit memeriksa dua kondisi tersebut.
- Verify: reader validation/query/projection unit; actual local RLS reads.
- Files: `research-articles.ts` baru, `public-content.ts`, existing public unit,
  new article reader unit, dedicated integration test. Dependency: A2.

### A4 — Halaman baca dan failure states (M, ≤5 file)
- Server Component `/publikasi/[id]`, metadata safe, identity/return link,
  optional cover/source/file, disclaimer, unavailable recovery.
- Acceptance: published readable; draft/deleted unknown notFound; no HTML
  execution; unavailable is not a fabricated article; 320px reading works.
- Verify: real-browser direct loads + keyboard/axe; route/error unit if useful.
- Files: detail `page.tsx`, reading component + scoped CSS, error boundary,
  browser integration test. Dependency: A3.

### A5 — Sambungkan kartu beranda (M, ≤4 file)
- Real DB research cards link internally with "Baca selengkapnya"; preserve
  static fallback disabled behavior and existing card/grid/disclaimer.
- Acceptance: same-tab detail; legacy source/file available on detail; card
  query/DOM contains no full body; empty/unavailable policy intact.
- Verify: unit DTO/card href plus browser homepage→detail→download/navigation.
- Files: `PublicationSection.tsx`, `public-content.ts`, projection tests,
  article browser tests. Dependency: A4.

### A6 — Invalidasi lintas route dan aset (M, ≤5 file)
- Content mutations invalidate home/admin/detail; identify affected research
  details before asset mutation/reference removal. Preserve durable cleanup.
- Acceptance: edit/unpublish/delete already visited article removes old content;
  asset replace serves current bytes; protected reference/delete rules intact.
- Verify: revalidation unit assertions + actual repeated/client navigation tests.
- Files: `editorial-records.ts`, relevant asset mutation helper, unit tests
  for each helper, one integration file. Dependency: A5.

### Checkpoint C2
- End-to-end admin draft→published→card→detail→attachment→unpublish passes.
- Review public appearance and direct-URL denial before broad regression changes.

### A7 — Rekonsiliasi test lama (M, ≤5 file per increment)
- Adapt intentional research CTA assertions to internal article navigation;
  retain asset byte assertions at their new detail location.
- Acceptance: no checks disabled; no weaker auth, stale, empty, unavailable or
  other-section expectations. Old seeded research with null body is covered.
- Verify: existing editorial-browser, phase3-regressions, editorial integration,
  full public unit/browser. Files limited to test fixtures/harnesses per batch.
  Dependency: A6.

### A8 — Full verification dan panduan (M, ≤4 docs/test files)
- Fresh frozen-compatible build/types/lint/audit/unit/SQL + production browser,
  public/other sections/login/status/assets regressions, failure modes and
  migration rehearsal evidence. Document exact counts, not assumed old totals.
- Acceptance: semua spec terpenuhi atau blocker tercatat; preserve original
  local records; update preview from the correct branch; no remote writes.
- Verify: full commands from spec, git diff/status, manual review.
- Files: article guide/evidence, this plan/checklist, existing guide if needed.
  Dependency: A7.

## Risiko dan mitigasi

| Risiko | Mitigasi |
| --- | --- |
| DB belum migration tapi app sudah deploy | Migration-first deployment order; safe source error; no fabricated fallback article |
| Riset lama tanpa body dianggap invalid | Nullable additive column; explicit legacy fixtures/summary-only behavior |
| Public list membawa body terlalu besar | Metadata-only select dan DTO kartu terpisah |
| Perubahan CTA melemahkan regresi file | Move actual download/bytes assertions to detail; keep browser end-to-end |
| Unpublish masih tampil dari cache | Fresh reads + detail invalidation + revisit/client-navigation tests |
| Editor teks tidak memenuhi ekspektasi blog | Approve paragraph-text scope first; no hidden rich-text dependency |
| Header anchor rusak pada detail | Explicit `/#section` targets or purpose-built public reading navigation |
| User local data ter-reset | No reset of reviewer stack; separate rollback rehearsal database |

## Gate

Pengguna telah menyetujui URL `[id]`, editor teks paragraf, detail untuk konten
lama tanpa body, perubahan CTA dan migrasi lokal, lalu mengizinkan penyelesaian
seluruh slice serta commit satu file/satu pesan setelah tes lulus. C1/C2 diperiksa
secara teknis pada workflow lokal; persetujuan manual akhir tidak disimpulkan
dari passing tests. Fase 4 menunggu review/merge pengguna.

## Rekonsiliasi implementasi

- A2 dipisah menjadi kontrak/validasi dan UI; input lama tetap didukung.
  Tes admin dan public detail terkonsolidasi di `tests/integration/research-articles.mjs`,
  bukan file admin-only tambahan. Batas per increment tetap kecil.
- Tidak perlu mengubah seed untuk mengarang body atau menambah metadata DB.
- Detail reader terpisah; perubahan DTO kartu hanya menambah internal href.
- Invalidasi aset menggunakan pola page secara konservatif, bukan query
  referensi tambahan; alasan dan assertions dicatat dalam evidence.
- Next 16.4.6 menggunakan `retry()` untuk refetch setelah error server;
  uji outage nyata menangkap perbedaan dari reset-only.
- Panduan/evidence: `docs/publication-articles.md`,
  `docs/publication-articles-verification.md`.
