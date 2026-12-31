# Runbook Vercel + Supabase Free

**Belum merupakan izin deployment.** Terapkan hanya setelah release candidate
lokal lulus, target diperiksa, dan pemilik mengizinkan tahap hosted tersebut.
Jangan jalankan runner `tests/integration/*local*`, grants, atau quarantine terhadap
hosted. Semua contoh credential di bawah adalah nama variabel, bukan nilainya.

## 1. Keputusan dan penanggung jawab sebelum staging

Catat dalam release ticket: commit immutable, pemilik deployment, domain/Preview
yang diizinkan, Vercel plan/region, Supabase project staging dan production,
operator backup, penerima alert, jadwal cutover dan orang yang boleh rollback.
Pastikan paket Vercel sesuai penggunaan organisasi dan durasi function 120 detik;
uji latensi finalisasi pada region nyata. Jangan menganggap paket gratis memberi
SLA, PITR atau layanan email produksi.

Usulan awal, **menunggu persetujuan pemilik**: backup setiap hari dan sebelum
migrasi/cutover, RPO 24 jam, RTO 4 jam, retention 7 harian + 4 mingguan.
Ukuran/transfer Storage dan durasi restore nyata dapat memerlukan target berbeda.
Tidak boleh cutover sebelum owner, target dan hasil restore rehearsal disetujui.

## 2. Environment dan konfigurasi provider

| Variabel | Scope | Catatan |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | build + runtime | URL HTTPS project target, tanpa path/query |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | build + runtime | Publishable/anon, bukan service-role/secret |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | build + runtime | Public production site key, domain allowlist tepat |
| `APP_ORIGIN` | preflight | Origin HTTPS final; bukan wildcard |
| `ADMIN_LOCAL_CAPTCHA_BYPASS` | hanya fixture loopback | **Hapus pada semua deployment** |

Turnstile secret dipasang di pengaturan CAPTCHA **Supabase Auth**, bukan browser
atau Vercel. Aktifkan Turnstile di Auth; sekadar memasang widget belum melindungi
password endpoint langsung. Tidak perlu app service-role key. `APP_ORIGIN` saat
ini input preflight, bukan pengganti pemeriksaan Origin terhadap request aktual.

Atur Preview dan Production secara terpisah. Variabel `NEXT_PUBLIC_*` tertanam
saat build: setelah mengganti project/key, **rebuild**, bukan hanya restart.
Jangan menunjuk Preview mutatif ke production. Lindungi Preview dari indexing
dan akses umum menggunakan kontrol platform yang tersedia pada paket terpilih.

Supabase Auth: signup/anonymous signup dimatikan; satu membership admin aktif;
native Auth rate limits diperiksa dan diuji dengan akun staging milik operator.
Tidak ada klaim cooldown per-akun yang identik dengan hook berbayar lama.
Konfigurasikan site URL/redirect allowlist spesifik, SMTP provider dan sender
terverifikasi. Uji reset password/email delivery melalui jalur yang didukung;
jangan mengasumsikan ada UI recovery jika belum disediakan aplikasi.

Sebelum build:

```powershell
# Shell memiliki environment target yang diisi operator secara aman.
# Perintah ini tidak membaca .env, mencetak nilai atau menghubungi provider.
node scripts/check-deployment.mjs
```

## 3. Inspect → backup → migrasi staging

1. Minta izin read-only untuk project yang disebut eksplisit. Periksa versi
   PostgreSQL/Storage, tabel/migration history, grants/RLS, trigger pada managed
   `storage.objects`, bucket privat, Auth config dan dashboard security issues.
2. Cocokkan semua tujuh migrasi dengan history. Jangan `db reset` atau menandai
   migration applied tanpa bukti schema identik. Jangan jalankan config hardening
   lama yang memerlukan hook Auth berbayar secara otomatis.
3. Backup terlebih dahulu jika target berisi data. Tinjau existing
   `documentation.image_path`: migrasi hanya menerima dua path statis lama atau
   NULL. Jika ada nilai lain, hentikan dan sepakati pemetaan; jangan hapus baris.
4. Setelah izin mutasi, tinjau dry-run migration push terhadap project eksplisit
   dengan CLI terverifikasi. Simpan daftar SQL yang akan diterapkan; baru apply
   setelah disetujui. Tidak mencantumkan perintah apply siap-jalan sebelum target
   dan history diperiksa.
5. Verifikasi privilege lima tabel, RLS anon/non-admin/admin, private buckets,
   guard insert/update OLD/NEW, quota intent, atomic replacement dan cleanup.
   Kompatibilitas trigger managed Storage **wajib dibuktikan di staging**.
6. Buat akun operator melalui Auth yang didukung, lalu membership admin melalui
   jalur operator database yang direview. Jangan salin akun/password fixture
   lokal atau membuka UI pengelolaan admin baru.

Seed migrasi memuat contoh konten. Pemilik menentukan keep/edit/remove per-record
sebelum publikasi. Pertahankan empat menu, Draft/Published, Urutan dan artikel
internal; jangan menghapus seed massal atau mengubah layout publik sebagai
bagian deployment.

## 4. Data, Auth dan Storage bukan satu paket

- **Schema:** migrations/RLS/grants/functions/triggers dan history terpisah.
- **Konten:** lima tabel konten/aset dan FK; pertahankan id dan Urutan.
- **Auth:** identitas/password hash merupakan data sensitif. Untuk target baru,
  lebih aman membuat akun operator baru; transfer Auth lintas project memerlukan
  prosedur provider terpisah. Jangan memindahkan session/refresh token.
- **Storage:** dump DB memuat metadata, **bukan byte objek**. Salin byte melalui
  API Storage resmi dengan manifest bucket/path/size/MIME/SHA-256 terenkripsi.
  Jangan menulis `storage.objects` manual atau memakai URL publik untuk backup.
  Jangan overwrite path final aktif: immutable-path guard berlaku juga saat
  pemulihan; rancang restore ke target kosong dan uji urutannya.
- **Config:** CAPTCHA/SMTP/API keys/redirects/project settings tidak pulih hanya
  dari dump. Simpan inventory non-secret dan referensi secret manager.

Jangan menyalin `.env.local`, `.tools`, akun uji, log privat atau service keys ke
artifact deployment/repository.

## 5. Backup dan restore rehearsal

### Akses operator yang diperlukan

Pemilik memilih environment operator, bukan membagikan secret lewat chat.
Gunakan environment proses yang dapat diakses agent; jangan mengubah `.env.local`
atau memasukkan credential operator ke Vercel.

- `SUPABASE_BACKUP_DB_URL`: connection string project dari **Connect**,
  direct connection atau session pooler bila jaringan tidak mendukung IPv6;
  bukan transaction pooler untuk dump/restore rehearsal.
- `SUPABASE_ACCESS_TOKEN`: token management dengan expiry singkat dan izin
  minimum yang tersedia. Endpoint update Auth mendokumentasikan
  `auth_config_write` dan `project_admin_write`; read config memerlukan izin
  read yang sesuai. Tidak memerlukan izin billing, delete-project atau upgrade.
  Jika paket/token tidak mendukung scope sempit, operator harus menilai akses
  yang lebih luas; jangan menyebut token itu project-scoped tanpa bukti.
- `TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY`: produksi, domain allowlist
  `gibei-uisi.vercel.app` dan Preview spesifik yang disetujui. Key dummy dilarang.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_ADMIN_EMAIL`,
  `SMTP_SENDER_NAME`: provider yang sudah disetujui pemilik; jangan membuat
  layanan atau membeli paket baru secara otomatis.

Site key saja nantinya boleh menjadi `NEXT_PUBLIC_TURNSTILE_SITE_KEY` pada build
aplikasi. Secret Turnstile hanya dipasang ke Auth provider. App runtime tetap
tanpa DB password, management token, SMTP password atau service-role key.
Setelah pekerjaan, revoke token operator sementara dan hapus variabel proses
yang tidak diperlukan; jangan rotate credential lain tanpa izin.

### Pelaksanaan backup

Free tidak memberi asumsi backup harian/PITR managed. Operator harus mengekspor
dan memverifikasi backup off-site sendiri. CLI 3.6.0 `db dump --help` telah
diperiksa; contoh berikut **hanya setelah izin read/export target**:

```powershell
# DB_URL diisi melalui secret manager/shell aman; jangan echo atau unggah log.
supabase db dump --remote="$env:DB_URL" --role-only -f roles.sql
supabase db dump --remote="$env:DB_URL" -f schema.sql
supabase db dump --remote="$env:DB_URL" --data-only --use-copy -f data.sql
```

Simpan di direktori terenkripsi di luar repo. Tinjau coverage managed Auth/
Storage schema dan migration history sesuai panduan resmi; dump default tidak
boleh diasumsikan meliputi seluruh customization/history. Dump role/data dapat
memuat hash/password/PII. Batasi akses, jangan masukkan ke output CI.

Freeze penulisan admin selama snapshot DB + manifest + byte Storage agar FK dan
objek konsisten. Selesaikan/reconcile intent aktif terlebih dahulu; jangan
memulihkan capability/journal sementara sebagai upload aktif. Catat waktu,
commit, jumlah/hash manifest dan keberhasilan export, tanpa secret dalam laporan.

Restore **ke project disposable baru yang diizinkan**, bukan overwrite produksi.
Ikuti prosedur provider untuk managed schemas/roles/trigger/encryption key jika
digunakan; jangan mematikan trigger keamanan pada produksi agar restore lolos.
Reapply customization milik aplikasi dari migrasi yang direview. Pulihkan byte
dan metadata dengan urutan yang telah dibuktikan kompatibel dengan guard.

Syarat hasil restore: counts/FK dan manifest hash cocok, satu admin aktif,
anon draft/private denial, login CAPTCHA, CRUD, upload baru/replacement, stream
file 20 MiB, unpublish denial dan cleanup lulus. Ukur RPO/RTO aktual dan minta
persetujuan pemilik.

Rehearsal backup hosted ke clone lokal pada 22 Desember 2026 lulus untuk
125 fingerprint tabel, ownership managed, pemulihan satu objek Storage dengan
checksum sama, serta tujuh migrasi/324 assertion SQL. Ini bukan bukti seluruh
smoke hosted di atas telah lulus; admin/Preview/SMTP masih gate terpisah.

Runner `scripts/restore-hosted-local.mjs` mensyaratkan opt-in lokal, membuat
project/network/volume disposable baru, dan memverifikasi port DB/API terikat
ke `127.0.0.1` sebelum memasukkan backup. Jangan restore data privat ke binding
Docker default semua interface. File Kong dari writable layer dipertahankan
secara privat selama rebind; readiness Auth/Storage/REST wajib lulus sebelum
operasi data. Role referensi tambahan hanya dibuat NOLOGIN lokal; jangan
menyalin password role atau mengubah privilege role hosted.

Apply hosted memakai `scripts/apply-reviewed-hosted.mjs` dengan opt-in eksplisit,
target yang cocok dengan backup, evidence restore sukses, CA verify-full dan
hash SQL hasil review. Satu transaksi mencakup SQL migrasi dan journal dengan
versi aslinya; dua history legacy tidak dihapus. Jika acknowledgement terputus,
periksa journal/SQL persis sebelum retry, bukan reset atau down migration.

## 6. Smoke Vercel Preview dan cutover

Jalankan serial pada HTTPS:

- `/api/health` 200 dengan DB sehat; simulasi gangguan staging terkontrol memberi
  503, bukan 200 fallback beranda. Health tidak membuktikan Auth/SMTP/Storage.
- CSP nonce, tidak ada eval/inline script, hanya origin Storage target dan frame
  Turnstile login; cookie HttpOnly/Secure, logout/session denial dan Origin/CSRF.
- Direct Auth API menolak missing/invalid CAPTCHA dan menerima challenge sah;
  native rate limits bekerja tanpa membocorkan keberadaan akun.
- Maksimum 5 MiB image / 20 MiB document create dan replace. Network membuktikan
  request Next kecil; byte hanya PUT ke quarantine privat, tanpa session JWT.
- Invalid signature/oversize/expired token/replay ditolak; private DTO tidak
  membocorkan path/URL final. Public streaming melewati endpoint aplikasi.
- Concurrent stale replace, lost-response retry, cleanup/restart, referenced
  delete denial, public published/article, unpublish dan seluruh empat menu.
- Mobile/keyboard/axe, error/partial-success retention, tidak ada hydration/CSP
  error. SMTP reset dan operator recovery diuji dengan mailbox yang dikontrol.

Setelah semua gate disetujui: freeze admin writes, backup final, deploy commit
yang sama dengan environment production benar, smoke, kemudian buka penulisan.
Tidak ada hosted apply/deploy/cutover yang dilakukan oleh persiapan lokal ini.

## 7. Cleanup, monitoring dan rollback

Cleanup normal berlangsung saat upload/finalize dan endpoint admin
`POST /api/admin/assets/cleanup` (same-origin dan authenticated admin).
Ulangi terbatas sampai `hasMore=false`; jika gagal, jangan menghapus journal,
melonggarkan guard atau menghapus objek berdasarkan path dari caller.
Tidak ada worker cron/service-role baru; owner memeriksa cleanup berkala dan
sesudah gangguan. Journal tetap persisten; monitor pertumbuhannya.

Pantau health eksternal, error/latensi function, Auth failures/rate limit,
Storage quota/egress dan cleanup backlog. Jangan mencatat password, token CAPTCHA,
session, signed capability URL atau byte dokumen. Quarantine tetap privat,
tetapi memakai quota provider. Aktifkan alert dashboard dan tentukan tindakan
saat mendekati quota; Free bisa mengalami pause/limit, bukan SLA uptime.

Rollback aplikasi ke deployment **kompatibel yang telah diuji**, bukan otomatis
ke baseline multipart lama: Vercel membatasi body besar dan semantik upload sudah
berubah. Biarkan additive migrations/grants/journal terpasang. Jangan down-migrate
atau restore DB produksi hanya untuk rollback UI. Untuk cacat upload/auth,
batasi admin access, pertahankan public read jika aman, lalu forward-fix.

Untuk korupsi data: hentikan writes, pertahankan bukti/backup keadaan sekarang,
restore ke target baru dan verifikasi sebelum switch. Perubahan project/key
memerlukan rebuild dan login ulang; jangan reuse session/capability lama.

## Referensi

- [Supabase backup Free dan batas Storage backup](https://supabase.com/docs/guides/platform/backups)
- [CLI backup/restore dan transfer Storage](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore)
- [Turnstile CSP](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)
- [Turnstile dummy keys, hanya untuk tes](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)
