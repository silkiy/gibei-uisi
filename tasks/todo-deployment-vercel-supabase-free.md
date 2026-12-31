# Checklist persiapan deployment

Acuan: [spesifikasi](spec-deployment-vercel-supabase-free.md) dan
[rencana](plan-deployment-vercel-supabase-free.md).

Status: P1–P9 terverifikasi lokal (keyboard boundary, bukan internal iframe).
Rehearsal produksi 14 suite + public/outage serta
CAPTCHA browser/provider dummy lulus. Tujuh migrasi hosted dan provisioning
satu admin terverifikasi lulus. Deployment Preview terisolasi READY;
limited smoke cloud lulus. CAPTCHA hosted target Preview aktif dan negative
direct-Auth smoke lulus; pemilik telah mengonfirmasi challenge/login positif.
Spacing admin UI-only lulus empat menu × tiga viewport; bukan bukti CRUD hosted.
P10/P11/P12 masih mempunyai gate terbuka dan P13 tetap blocked.
Checklist kosong berarti belum diimplementasikan/diverifikasi, bukan gagal.

## P0 — Kontrak dan isolasi

- [x] Vercel dan Supabase Free dikonfirmasi; target Supabase baru.
- [x] D2/D3 diizinkan; penerapan hosted/deployment tetap terpisah.
- [x] Spesifikasi diperbarui, rencana dan checklist disiapkan.
- [x] Rencana/task ditinjau pemilik sebelum implementasi: “Jalankan bertahap”.
- Verifikasi: baca diff dokumen, tanpa membaca/mengubah `.env.local`.
- File: tiga dokumen `tasks/*deployment-vercel-supabase-free.md`.

## P1 — Explicit table privileges

- [x] Tambahkan tes privilege aktual yang gagal pada baseline strict grants.
- [x] Tambahkan migrasi additive minimum; jangan lemahkan RLS/RPC.
- [x] Runner disposable local-only membuktikan fresh strict dan legacy grants;
      semua SQL lulus, bukan hanya assertion baru.
- Dependensi: P0. Ukuran: 5 file, termasuk tes guard runner.
- File: migrasi baru, `supabase/tests/admin_table_privileges.sql`,
  `tests/integration/database-grants.mjs`,
  `tests/unit/database-grants-runner.test.ts`, laporan bukti lokal.
- Verifikasi: runner dengan opt-in reset hanya pada fixture disposable; anon/
  non-admin mutation dan draft denial tetap lulus; simpan red→green evidence.
- Bukti: [laporan](../docs/deployment-readiness.md): 281/281 SQL pada masing-masing
  strict/legacy, 133/133 unit dan lint lulus; `.env.local` tetap sama.

## P2 — Signed upload proof, sebelum schema final

- [x] Uji URL signed nyata: no-upsert, expiry, replay, no JWT browser, private
      quarantine dan pembatasan insert setelah retirement/claim.
- [x] Buktikan cleanup bersaing dengan late/in-flight insert tidak mengakui
      complete saat orphan masih bisa datang.
- [x] Catat go/no-go dan kontrak RPC/state berdasarkan bukti.
- Dependensi: P1. Ukuran: 5 file termasuk guard runner dan pembaruan laporan/checklist.
- Verifikasi: local Storage nyata, marker bytes dan metadata readback, bukan mock
  atau hanya HTTP 2xx; fixture dihapus secara terverifikasi.
- Bukti: [laporan P2](../docs/deployment-readiness.md#p2-bukti-signed-upload-karantina).
  **GO untuk P3 lokal**, bukan izin deployment. File fisik, metadata, bucket,
  Auth users/admin dan volume disposable dibersihkan pada run sukses terakhir.

## P3 — Persistent intent dan quarantine lifecycle

- [x] Migrasi additive bucket privat/intent/RPC/guard/RLS dan outstanding quota.
- [x] Claim/transisi/final path/hasil/recovery persisten dan atomik.
- [x] SQL tests untuk admin/non-admin/anon, quota, replay, expiry dan cleanup.
- Bukti: 324/324 SQL pada masing-masing fresh strict/legacy; broader
  restart/lease-expiry rehearsal tetap dicakup P5.
- Dependensi: P2 go. Ukuran: 3–5 file, pecah bila perlu.
- Verifikasi: fresh strict/legacy SQL, bukti invariant path final tidak bisa
  ditulis ulang melalui signed capability.

## P4 — Create upload melalui intent/finalize

- [x] Endpoint JSON kecil memeriksa auth/Origin/strict fields sebelum mutasi.
- [x] Bounded download dan validator byte lama dipakai sebelum final persist.
- [x] Create menghasilkan safe DTO; lost-response retry tidak menggandakan aset.
- Dependensi: P3. Ukuran: 3–5 file.
- File: modul direct-upload server, route intent/finalize, unit/integration tests;
  ekstraksi persistence lama hanya jika diperlukan, sebagai slice tersendiri.
- Verifikasi: TDD, local Storage actual, oversize/signature mismatch dan false
  success/partial failure.

## P5 — Replacement dan recovery

- [x] Intent merekam target versi/path; stale/concurrent finalize tidak
      menimpa pemenang atau menghapus byte aktif.
- [x] Cleanup quarantine/final gagal tetap persisten dan retry idempotent.
- [x] Restart proses dapat memulihkan intent tanpa menyentuh aset aktif.
- Bukti: fresh-process reconciliation lulus untuk live lease, expired
  claimed/receiving, abandoned final/quarantine absence dan late finalize denial;
  signed-upload driver lengkap lulus dan stack disposable dibersihkan.
- Dependensi: P4. Ukuran: 3–5 file.
- Verifikasi: actual concurrent requests, marker byte readback, fresh-process
  recovery dan replay tests; old object hanya dihapus setelah applied confirmed.

## P6 — Browser direct upload dan CSP

- [x] `AssetUpload` memakai small intent → direct private upload → small finalize;
      tidak mengirim byte besar ke Next atau menerima session JWT.
- [x] Pertahankan stale selection, validation retention, partial-applied feedback,
      keyboard dan delete confirmation yang ada.
- [x] CSP hanya mengizinkan origin Storage target yang tepat; streaming publik
      tetap private-URL-free. Kontrak endpoint multipart lama dijelaskan.
- Dependensi: P5. Ukuran: 3–5 file.
- Verifikasi: production browser 5/20 MiB create/replace/serve/delete, network
  inspection, 320/640/1440px + axe, unauthorized/CSRF denial.

## P7 — Server CAPTCHA contract

- [x] Validasi token bounded/strict dan teruskan sebagai auth `captchaToken`.
- [x] Missing required config/token fail closed tanpa provider detail leak.
- [x] Unit tests red→green; disabled signup/recovery behavior tetap jelas.
- Dependensi: P1. Ukuran: 3–5 file.
- File: login parser/action/config dan tests.
- Verifikasi: tests tanpa hosted, reset expected token expiry/error handling;
  jangan mengklaim cryptographic validation dari bentuk string.
- Progres: parser/config terhubung ke Server Action/widget; hosted provider
  enforcement belum aktif/diverifikasi. 164 unit tests dan lint lulus.

## P8 — Turnstile widget dan login runtime

- [x] Script resmi tanpa dependency baru bila memungkinkan; nonce/CSP cocok.
- [x] Reset setelah percobaan, expiry/error/retry, keyboard boundary/mobile/axe.
- [x] Browser tetap tanpa access/refresh token dan public site tanpa widget.
- Bukti: fresh production CAPTCHA rehearsal lulus pada 320/640/1440px,
  named group + axe, reset, missing-token action denial dan login HttpOnly.
  Direct Auth lokal diuji dengan dummy pass/fail; key produksi tetap gate hosted.
  Rehearsal tambahan lulus: simulasi callback expiry/error/timeout mengosongkan
  token dan menonaktifkan submit; completion baru memulihkan submit. Tab/Enter
  melewati boundary widget tanpa focus trap. Ini bukan audit keyboard internal
  iframe Cloudflare. Real widget/mobile/axe dan provider dummy pass/fail tetap
  diuji terpisah tanpa interception.
- Dependensi: P7. Ukuran: 3–5 file.
- Verifikasi: official test keys hanya untuk disposable tests; token hilang/
  invalid ditolak. Provider real enforcement tetap gate P12.

## P9 — Readiness dan Vercel preflight

- [x] Read-only bounded readiness 200/503 generic/no-store, empty published valid,
      unavailable tidak dianggap sehat lewat fallback.
- [x] Preflight konfigurasi target membedakan local test dan hosted release,
      build-time environment dan runtime Vercel terdokumentasi.
- [x] Tidak ada hardcoded project reference/secret atau paid configuration.
- Dependensi: P6/P8. Ukuran: 3–5 file.
- Verifikasi: unit + real production HTTP dengan provider available/unavailable,
  next build/typecheck/lint dan environment unchanged.

## P10 — Operasional dan rollback

- [x] Runbook env/Preview/Production, SMTP/redirect/CAPTCHA dan asset cleanup.
- [x] Schema/content/Auth/Storage transfer dipisahkan; backup/restore serta
      rollback aplikasi non-destruktif; contoh konten menunggu keputusan.
- [ ] Monitoring/owner/alert/Free quota/pause dan post-launch checks dicatat.
- Dependensi: P9. Ukuran: 2–4 file docs/example non-secret.
- Verifikasi: cocokkan perintah dengan CLI/SDK resmi; label local-only dan hosted
  opt-in; jangan menyalin test account atau mengusulkan reset target.
- File: `docs/deployment-runbook.md`; CLI 3.6.0 dump help dan panduan resmi
  dicocokkan. Owner/RPO/RTO/retention masih memerlukan keputusan pemilik,
  restore backup hosted ke clone lokal lulus (125 tabel/1 objek/324 assertion).
  Checklist ini bukan izin remote.

## P11 — Local release candidate

- [ ] Unit, SQL strict+legacy, lint, audit, typecheck dan fresh production build.
- [ ] Seluruh serial CRUD/security/article/assets/login/status/browser/public
      regressions + recovery/outage yang relevan; tidak menonaktifkan tes.
- [ ] Laporan bukti, diff review, cleanup fixture, environment unchanged;
      status hanya “siap staging”, bukan “siap produksi”.
- Dependensi: P10. Ukuran: 1–3 file laporan/checklist, test fixes dipisahkan.
- Verifikasi: perintah dan jumlah hasil aktual dicatat; stop bila critical gagal.

## P12 — Hosted staging, blocked sampai izin terpisah

- [x] Izin read-only/target staging dan konfigurasi non-secret terkonfirmasi.
- [x] Izin penerapan migrasi/config; target inspected, backup lokal dan restore
      ke clone disposable lulus. Backup off-site/retention masih gate produksi.
- [x] Tujuh migrasi hosted ter-commit dengan versi/journal SQL asli;
      dua history legacy, data sumber dan metadata Storage asli tetap utuh.
- [x] Akun operator verified diaktifkan; readback tepat satu admin aktif,
      tanpa password change atau mengganti admin lain.
- Pemilik mengonfirmasi edit `.env.local`; target/key diperiksa privat,
      baseline tidak ditimpa. Preview memakai salinan source allowlist dan
      override public env per deployment; tidak mengubah env global.
- Fresh 176/176 unit, lint, typecheck dan audit produksi lulus. Tambahan tes
      CAPTCHA lokal lulus; hosted CAPTCHA belum diaktifkan.
- [x] Preview HTTPS READY pada Node 24; health 200 no-store dan login 200/CSP
      melalui akses Vercel terautentikasi, tanpa mematikan proteksi deployment.
- [x] Limited smoke final: public/login 320/640/1440 tanpa overflow/axe
      violation, keyboard login lulus, page errors nol, intent anonim 403.
- [x] Sesudah penambahan hostname, widget managed nyata tampil meminta
      interaksi manusia. Konfigurasi Auth target Preview diaktifkan dengan
      Turnstile; readback tanpa perubahan field lain.
- [x] Direct hosted Auth menolak missing/invalid CAPTCHA dengan
      `400 captcha_failed`, tanpa session (dua request terbatas).
- [x] Pemilik mengonfirmasi challenge nyata dan login akun existing berhasil
      pada Preview sebelumnya; bukan bukti otomatis Auth/CRUD/upload.
- [x] Spacing UI-only: empat menu + ringkasan/Kelola, 320/640/1440px,
      nol page error/axe violation; fresh build `admin-layout-xIRpX5`.
- [x] Spacing/Turnstile terbaru dideploy ke Preview `gibei-uisi-dxipgce0y-…`:
      READY, Node 24, health 200/no-store, intent anonim 403 dan admin denial.
- Gate: smoke public/login browser cloud terbaru timeout dan belum lengkap;
      allowlist hostname Turnstile baru + challenge manusia serta upload
      terautentikasi hosted tetap belum diuji.
- [ ] Vercel HTTPS cookie/Origin/CSP/cache, actual max upload/stream, Storage
      trigger, CAPTCHA langsung Auth API, native rate limits dan SMTP recovery.
- Dependensi: P11 + key/domain/SMTP/izin pemilik.
- Verifikasi: bounded staging smoke; jangan arahkan fixture mutation tests lokal
  atau menghapus remote guards untuk menjalankannya ke hosted.

## P13 — Production cutover, blocked

- [ ] Pemilik menyetujui release, konten, backup/restore evidence dan cutover.
- [ ] Apply/deploy mengikuti runbook target yang sudah diperiksa, health + smoke.
- [ ] Monitoring, owner on-call dan rollback siap; hasil observasi dicatat.
- Dependensi: P12 + persetujuan cutover terpisah.
