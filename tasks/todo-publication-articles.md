# Checklist: Halaman detail publikasi

Spec: `tasks/spec-publication-articles.md`.
Plan: `tasks/plan-publication-articles.md`.
Status: implementasi dan verifikasi lokal selesai; siap review/merge pengguna.
Human acceptance dan deployment remote tetap terpisah.

- [x] Pengguna menyetujui spec/plan: `/publikasi/[id]`, paragraf teks,
  kompatibilitas publikasi lama, CTA internal dan additive local migration.
- [x] A1 — SQL additive + legacy compatibility + constraints/RLS + rollback plan.
  131/131 SQL assertions; separate DB rollback/reapply; legacy/Auth/admin hashes
  unchanged. Evidence: `docs/publication-articles-migration.md`.
- [x] A2 — Admin Riset menyimpan body dengan auth/CAS/validation yang sama.
- [x] C1 — Review teknis fondasi lokal dan kontrak.
- [x] A3 — Reader detail published aman; query kartu tanpa full body.
- [x] A4 — Reading route/metadata, optional cover/file/source, disclaimer, 404
  serta unavailable recovery; mobile/keyboard/axe.
- [x] A5 — Baca selengkapnya membuka detail internal pada tab sama.
- [x] A6 — Home/admin/detail/asset invalidation; unpublish/delete safe.
- [x] C2 — Review teknis end-to-end dan screenshot tampilan publik.
- [x] A7 — Existing research tests reconciled, no assertions weakened;
  three other sections and old fixtures preserved.
- [x] A8 — Unit/SQL/build/typecheck/lint/audit/production browser full verification.
- [x] Panduan dan bukti aktual, data lokal kembali utuh, `.env.local` unchanged.
- [ ] Human acceptance; baru lanjut P4-01.

Tidak ada remote apply, reset database pengguna, service-role client, dependency
baru, public signup atau menu Blog tambahan. Commit lokal satu file/satu pesan
diizinkan setelah verifikasi; push/merge tidak dilakukan.
