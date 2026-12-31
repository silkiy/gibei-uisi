# Kesiapan deployment Vercel + Supabase Free

Status: **restore, tujuh migrasi hosted dan satu admin operasional lulus.
Preview READY; limited smoke dan CAPTCHA-negative hosted lulus.
Pemilik berhasil login, tetapi melaporkan dashboard berbeda/tidak berfungsi;
investigasi diperlukan dan deployment berikutnya ditahan.
Belum siap produksi**.
Lingkup dan rencana disetujui pemilik. [Checklist aktif](../tasks/todo-deployment-vercel-supabase-free.md).
Dokumen ini bukan izin menjalankan migrasi, reset, tes mutasi atau deployment ke
hosted. Target/schema/config telah diperiksa dengan izin pemilik; production
cutover tetap memerlukan persetujuan terpisah.

### Ringkasan terbaru — 22 Desember 2026

**Hasil hosted terbaru:** evidence
`.tools/restore-rehearsal-jMaQuU/hosted-apply-2026-12-22T03-17-36-323Z`
menyatakan passed. Ketujuh migrasi ter-commit dengan versi asli serta journal
SQL identik; kedua history legacy, fingerprint data sumber, dan metadata
Storage asli tetap utuh. Tidak ada reset database. Provider Auth/CAPTCHA,
membership admin dan deployment belum diubah oleh runner ini. Pemeriksaan
checksum byte Storage dilakukan pada backup/restore, bukan diulang oleh
runner apply hosted.

Pemilik mengonfirmasi sempat menambah lalu menghapus baris `.env.local`.
Hash masih berbeda; baseline tidak ditimpa. Pemeriksaan privat memvalidasi URL
target dan publishable key saat ini tanpa mencetak nilainya.

Akun dari `ADMIN_USER_ID` diverifikasi email confirmed, tidak deleted/banned,
lalu diaktifkan setelah izin eksplisit pemilik. Readback membuktikan tepat satu
admin aktif dan akun yang dimaksud cocok; password tidak diubah. Percobaan Docker
pertama berhenti sebelum koneksi karena daemon tidak aktif. Management API
mengembalikan 201; bukti dibaca ulang (bukan mengulang mutasi) untuk memastikan
hasilnya. Provider Auth/CAPTCHA dan deployment belum diubah oleh langkah ini.

Salinan allowlist `.tools/preview-source-eU8jpg` berisi hanya source aplikasi,
public assets, manifest/lockfile dan konfigurasi build. Tidak memuat `.env`,
backup, credential operator, `.git` atau symlink. Environment Preview yang
dibaca privat tidak mempunyai privileged/bypass variables, tetapi URL/key-nya
berbeda dari target yang disetujui dan site key Turnstile belum tersedia.
Deployment mendatang harus memberi override tiga variabel public secara
eksplisit per-deployment; jangan mengubah global Production atau menyalin env
privat ke source. Tes CAPTCHA tambahan sedang berjalan pada fixture lokal.

Gate aktif tetap Preview/CAPTCHA nyata, SMTP serta backup off-site/ownership.
Catatan di bawah merupakan urutan bukti historis, bukan status apply terkini.

Verifikasi source terbaru: **176/176 unit, lint dan audit dependency produksi
lulus**. Dry-run Vercel CLI 62.0.0 mendeteksi Next.js dan 106 file upload;
manifest diperiksa tanpa `.env`, operator, backup, `.git` atau symlink.
Deployment dimulai dengan target eksplisit `preview`, hanya override tiga
variabel public URL/key/site-key, tanpa secret operator atau perubahan global
environment. `engines.node=24.x` tetap ada pada source; versi aktual cloud
masih harus diperiksa dari hasil build. Tidak memakai `--prod`.

Tes CAPTCHA tambahan memakai interception script provider **pada halaman uji
lokal saja** untuk callback expiry/error/timeout, recovery token serta Tab/Enter
ke/dari boundary widget. Ini melengkapi uji Cloudflare/Auth nyata; tidak
mengklaim membuktikan keyboard internal iframe Cloudflare lewat simulasi.

Preview HTTPS berhasil dibuat:
`https://gibei-uisi-cj715dz2s-silkiys-projects.vercel.app`.
Inspection mengonfirmasi target `preview`, state `READY`, build Node `24.x`
dan fungsi `nodejs24.x` (bukan default project Node 26). Tidak ada promosi
Production. Akses publik mendapat redirect proteksi Vercel; CLI terautentikasi
memberi health **200 `{"status":"ok"}` no-store** dan login **200** dengan CSP
serta private/no-store. Cookie proteksi untuk smoke browser dibuat lewat akses
CLI resmi dan disimpan privat; proteksi project tidak dimatikan.

Rehearsal CAPTCHA tambahan pertama berhenti sebelum browser karena folder
tooling sementara lama kehilangan file modul (bukan kegagalan aplikasi).
Playwright existing yang utuh ditemukan di cache tooling; axe 4.14.1 dipulihkan
dari tar cache npm yang integrity-nya diverifikasi, ke folder temporary baru,
tanpa network/install scripts atau perubahan dependency/lockfile proyek.
Import diverifikasi sebelum rehearsal diulang. Hasil browser belum diklaim.

Smoke Preview pertama menemukan RED aksesibilitas axe 4.14.1
`label-content-name-mismatch` pada brand header: teks caption terlihat
`GALERI INVESTASI BEI` tidak termasuk aria-label. `Brand.tsx` diperbaiki hanya
pada accessible name non-compact; layout, caption dan compact brand tidak
diubah. Regression assertion ditambahkan pada browser suite public untuk
memastikan visible strong/caption tercakup dalam accessible name. Lint lulus.
Preview revisi dari salinan allowlist baru sedang dibuild; public browser smoke
belum dianggap GREEN sebelum axe dijalankan ulang pada hasil deploy.

Rehearsal CAPTCHA tambahan kini **lulus seluruhnya**: real Cloudflare widget
dan CSP/nonce pada 320/640/1440px + axe, missing-token denial, reset dan login
HttpOnly; simulasi expiry/error/timeout menghapus token/disable submit dan
completion baru memulihkan; Tab/Enter melewati boundary widget tanpa trap.
Actual local Auth dengan dummy pass/fail tetap lulus setelah simulasi.
Tidak menganggap simulasi sebagai bukti validasi key produksi atau keyboard
internal iframe. Teardown fixture dijalankan. Typecheck source setelah
perbaikan accessible name header juga lulus.

Preview revisi pertama masih mendapat rule axe yang sama meski caption sudah
dimasukkan ke aria-label. Daripada menambah variasi label, diagnosis browser
membandingkan native accessible name: menghapus override pada halaman uji
menghasilkan **nol pelanggaran** dan nama link tetap mencakup brand/caption.
Source kini menggunakan native text name tanpa aria-label; assertion regresi
menerima native name yang terbaca. Tidak mengubah tampilan atau menonaktifkan
rule axe. Lint/typecheck lulus; Preview baru sedang dibuild untuk verifikasi
end-to-end. `next typegen` juga memperbarui imports generated `next-env.d.ts`
dari `.next/dev/types` ke `.next/types`.

Widget key produksi pada Preview pertama tidak menghasilkan token dalam
browser otomatis dan menampilkan pesan gagal; submit tetap disabled.
Screenshot menunjukkan “Unable to connect to website”. Belum ada error code
provider yang terkonfirmasi, jadi **tidak mengklaim pasti hostname mismatch**.
Key aktif/allowlist hostname dan uji browser manusia masih gate. CAPTCHA
hosted tetap disabled sampai jalur yang benar tersedia; tidak memakai dummy
key, bypass aplikasi, atau mematikan proteksi Vercel untuk meloloskan tes.

Preview terbaru dengan native brand accessible name:
`https://gibei-uisi-5860m22ai-silkiys-projects.vercel.app`
(`.tools/preview-source-0nFNIn`). Inspection mengonfirmasi READY/preview dan
fungsi Node 24. Smoke awal pada versi ini sudah melewati keenam pemeriksaan
axe/responsiveness (public/login × 320/640/1440) dengan nol pelanggaran.
Assertion toggle password sempat membaca attribute segera sesudah Enter
sebelum update React; rerun menggunakan penantian perubahan DOM terukur
(bukan sleep tetap) untuk membedakan race test dari defect aplikasi.
Seluruh unit source terbaru tetap lulus (176), lint/typecheck lulus.

**Hasil smoke final:** evidence `preview-final-browser-smoke-result.json`
berstatus `limited-smoke-passed-hosted-captcha-blocked`. Keenam responsive/axe
checks lulus, keyboard login/toggle lulus setelah menunggu update React,
page errors nol, health 200/no-store, login 200/CSP/X-Frame-Options DENY.
Intent upload anonim (same-origin maupun cross-origin) ditolak 403 dengan
pesan generik. Kontrak handler/unit memang 403; ekspektasi awal 401 pada
skrip smoke keliru dan dikoreksi tanpa perubahan aplikasi. Ini belum
membuktikan CSRF pada sesi admin atau upload terautentikasi hosted.

Gate berikutnya memerlukan pemeriksaan Cloudflare: widget yang sesuai dengan
site key operator harus aktif dan hostname
`gibei-uisi-5860m22ai-silkiys-projects.vercel.app` terdaftar. Uji pada browser
manusia juga diperlukan untuk membedakan konfigurasi dari challenge failure
browser otomatis. Belum ada token valid pada Preview; jangan aktifkan CAPTCHA
Supabase sebelum jalur ini tersedia. Login admin sungguhan/actual 5–20 MiB
hosted upload belum diuji; password akun tidak diminta/diubah. Tidak ada
background task tersisa, commit, push atau promosi Production.

Pemilik kemudian mengonfirmasi hostname sudah ditambahkan di Cloudflare dan
menunjukkan Production existing `https://gibei-uisi.vercel.app/`, yang otomatis
dibangun dari commit lama. Preview CLI memang terpisah dari alur Git tersebut;
tidak memerlukan commit/push dan tidak mempromosikan Production. Retest widget
pada URL Preview yang sama sedang berjalan, tanpa deploy baru/rotasi key.

Read-only environment Production terbaru (sesudah konfirmasi pemilik)
sekarang memiliki URL/public key Supabase, tetapi **bukan target project
migrasi**, serta belum mempunyai Turnstile site key. Ini menggantikan fakta
presence historis saat inspeksi awal, bukan bukti kapan setting berubah atau
bahwa build lama sudah memakai setting baru. Environment Production tidak
diubah; target aplikasi lama tidak dipindah atau datanya digabung diam-diam.

Retest setelah hostname ditambahkan menunjukkan **widget managed tampil normal
dengan checkbox “Verify you are human”**, tanpa page error/network failure;
token belum ada karena interaksi manusia belum dilakukan. Ini berbeda dari
pesan gagal sebelumnya. Tantangan nyata tidak diselesaikan otomatis.

Dengan izin konfigurasi staging dan pemeriksaan bahwa Production environment
menunjuk target berbeda, Auth **pada project migrasi/Preview** kini disetel
`security_captcha_enabled=true`, provider `turnstile`, memakai secret privat
operator. Snapshot sebelum/response/sesudah disimpan privat; readback
memastikan signup tetap disabled, anonymous tetap disabled, dan tidak ada
field konfigurasi lain berubah. Tidak mengubah password, SMTP atau environment
Vercel Production. Ini bukan promosi Production.

Negative smoke langsung ke hosted Auth lulus untuk dua request terbatas
dengan akun probe non-existing: CAPTCHA hilang maupun token invalid
mendapat **400 `captcha_failed`**, tanpa session. Ini membuktikan enforcement
server-side, bukan keberhasilan key pair/challenge manusia. Login admin
positif dan actual upload hosted masih menunggu pengguna menyelesaikan
challenge di browser normal lalu login dengan password existing. Jangan
mengirim password/token challenge melalui chat.

Pemilik melaporkan challenge manusia berhasil, tetapi lupa credential akun
dummy. Sesudah diskusi, pemilik menyetujui penggantian email akun existing ke
email kampus serta password khusus aplikasi; UUID/membership tetap sama,
tidak membuat admin baru. Transfer ke akun institusional GIBEI kelak merupakan
operasi terpisah. **Belum ada perubahan identitas/password:** variabel privat
`ADMIN_NEW_EMAIL` dan `ADMIN_NEW_PASSWORD` belum tersedia. Jangan menebak nilai,
memakai password kampus, atau menaruh credential tersebut di `.env.local`.

Perapian widget login disetujui: gunakan ukuran resmi flexible (minimal 300px)
saat container cukup, compact 150×140 pada ruang sempit, posisi terpusat dan
status yang rapi; tanpa CSS scale/crop, perubahan public layout, provider
bypass, atau perubahan aturan submit/token. Kontrak ukuran dikonfirmasi dari
dokumentasi Cloudflare. Tes layout RED sedang dijalankan sebelum source
widget diubah. Tidak ada perubahan Production/deploy baru pada langkah ini.

Pemilik kemudian menyediakan email kampus/password lewat file operator dan
memilih password 13 karakter. Rekomendasi 16 bukan syarat aplikasi; policy
provider existing minimum 6 tidak diubah/diturunkan. Operasi admin resmi
`auth.admin.updateUserById` memperbarui email/password **pada UUID yang sama**,
setelah preflight memastikan akun masih dummy dan tepat satu admin aktif.
Service-role existing digunakan hanya dalam memori proses operator, tidak
ditulis ke source, environment aplikasi, argv atau output.

Readback memastikan email cocok dengan input privat dan membership tetap
tepat satu admin aktif. Provider mengakui update password; auth.sessions
akun tersebut turun dari satu ke nol. Tidak mengklaim access JWT lama langsung
tidak berlaku; login baru tetap gate challenge manusia. Tidak membuat akun
baru, mengubah Auth policy, SMTP, atau deployment Production. Admin update
diterapkan langsung tanpa confirmation flow sesuai API resmi; penguasaan
mailbox tidak diverifikasi independen melalui email. Credential tidak dicetak
atau disalin ke `.env.local`. Evidence `admin-identity-update-*` disimpan privat.

Tes layout RED selesai dengan mismatch `justify-items: normal` vs `center`
pada widget sempit. Perbaikan source menambahkan ResizeObserver pada container
nyata (bukan breakpoint viewport), memilih ukuran resmi flexible saat >=300px
dan compact di bawahnya, memusatkan widget serta merapikan jarak/status.
Pergantian mode render mengosongkan token; perubahan lebar dalam mode sama
tidak sengaja me-reset challenge. Tidak ada scale, crop, hidden challenge,
perubahan callback keamanan, public layout atau dependency.

Source baru lulus 176 unit, lint dan typecheck. Rehearsal CAPTCHA GREEN sedang
berjalan untuk widget nyata, responsive/axe, callback expiry/error/reset,
keyboard, pergantian mode dan provider dummy pass/fail; belum dilabeli selesai
atau dideploy ulang sebelum hasilnya keluar. Preview existing masih versi
tampilan lama, tetapi identitas admin baru sudah berlaku di target Auth-nya.

Rehearsal GREEN perapian Turnstile kini lulus: widget Cloudflare nyata,
320/640/1440 + axe, reset/login HttpOnly, perpindahan compact/flexible dengan
token lifecycle, callback failure/expiry/timeout, keyboard boundary serta
actual local Auth dummy pass/fail. Fixture telah diteardown; source belum
dideploy ulang.

Pemilik melaporkan berhasil login dengan credential baru, tetapi dashboard
sangat berbeda dari sebelumnya dan belum berfungsi. Ini bukan bukti CRUD
hosted sukses; **stop deploy/perubahan UI tambahan** sampai URL target,
screenshot perbandingan dan satu reproduksi aksi gagal diterima. Jangan
meminta password/cookie/token atau mengasumsikan keluhan hanya kosmetik.
Dashboard existing tidak dirombak pada slice Turnstile ini; penyebab keluhan
(termasuk target/versi aplikasi) belum terkonfirmasi.

Pemilik mengonfirmasi URL `/admin` pada Preview final dan screenshot Ringkasan:
baik link Kelola maupun empat menu kiri dilaporkan tidak berpindah halaman.
Read-only Vercel logs menunjukkan banyak GET ke keempat `/admin/*` (200,
cache MISS), tanpa entry error/fatal; HTTP 200 saja bukan bukti navigasi benar.
Hash source route catch-all, AdminShell, contracts, proxy dan next.config
identik antara repository dan source deployment tersebut.

Reproduksi `tests/integration/admin-navigation-local.mjs` memakai production
build + Auth dummy fixture disposable untuk mengklik empat sidebar dan Kelola
(bukan hanya `page.goto` tiap editor). Tidak memuat hosted credentials atau
mengubah data hosted. Reproduksi sedang berjalan; dua guard runner tambahan
beserta guard release/CAPTCHA dan lint lulus. Perbaikan dashboard belum
diterapkan dan deployment tetap ditahan. Pemilik diminta membandingkan
direct navigation `/admin/divisi` untuk mengisolasi client-side navigation.

Reproduksi lokal menunjukkan **empat sidebar berhasil** (URL, heading dan
aria-current berubah benar; tanpa page errors). Tes berhenti pada selector
overview yang salah: accessible name link berisi judul/deskripsi penuh, bukan
hanya “Kelola Divisi”. Selector diperbaiki menjadi href spesifik dalam
`.admin-overview`; ini belum membuktikan overview lulus dan bukan perubahan
aplikasi. Tidak menyimpulkan masalah cloud selesai dari sidebar lokal.

Diagnosis cloud interaktif `scripts/diagnose-preview-navigation.mjs` disiapkan
dengan opt-in, URL Preview persis, Chrome profile terisolasi dan challenge
manusia wajib. Email/password hanya dimuat dari file operator dan diisikan ke
form resmi; tidak memalsukan token, generate login link atau menonaktifkan
CAPTCHA. Sesudah pengguna menyelesaikan challenge, skrip hanya menguji
sidebar/direct/overview dan menyimpan console/response evidence privat;
tidak memutasi konten atau menyimpan sesi Supabase untuk penggunaan lain.
Tujuh guard tests runner dan lint lulus. Jendela diagnosis sedang dijalankan;
source/deploy dashboard tetap tidak diubah.

Diagnosis Chrome interaktif berhenti di `/admin/login`: tidak ada POST login
atau perpindahan ke dashboard, sehingga **belum mereproduksi navigasi cloud**.
Tidak menganggap ini password salah. Console yang tersimpan berisi blocked
iframe toolbar Vercel Live dan pesan provider; belum ada bukti keduanya
menyebabkan kegagalan menu. CSP tidak dilonggarkan dan tantangan tidak dibypass.
Jangan mengulang jendela/challenge secara buta; lanjut dari perbandingan direct
URL serta error Console pada browser pengguna yang sudah berhasil login.

Pemilik selanjutnya melaporkan navigasi sudah bisa dipakai dan mengirim
screenshot `/admin/pengurus` serta foto publik yang masih placeholder. Akar
keluhan navigasi sebelumnya belum terbukti; tidak mengklaim kode navigasi
sudah diperbaiki. Fokus aktif beralih ke pemasangan foto.

Read-only inventory target menunjukkan tiga pengurus Published, **nol
`photo_asset_id` terisi**, satu aset image/public dan satu upload intent
`applied`. Screenshot dropdown “Foto pengurus” juga masih “Tidak dipasang”.
Artinya ada metadata aset hasil upload, tetapi belum ada hubungan foto ke
pengurus. Byte download tidak diuji pada diagnosis ini. Tidak memasang atau
menerbitkan aset atas nama pengguna tanpa pilihan record yang eksplisit.
Pengguna diarahkan memilih aset di dropdown lalu “Simpan perubahan” pada
record Published; tidak perlu upload berulang hanya untuk memasang referensi.

Permintaan pemilik terbaru memperbolehkan perapian spacing dashboard dari
screenshot Divisi/Pengurus/Riset. Scope hanya CSS admin/kelas layout semantik:
sekitar 8px label→input, 20px antar-field, 24px antar-kelompok/card/status;
empat menu, editor fields, data, submit/upload dan public layout tetap sama.
Tidak melanjutkan redesign dashboard atau perubahan schema/identitas.

Tes browser pada production fixture diperluas untuk mengukur jarak instruksi
ke card, antar-field, label→input, area upload/actions serta no-overflow pada
320/640/1440px. Run RED sedang berjalan sebelum perubahan spacing source.
Global public reset `h1,h2,h3,h4,p,dl,dd { margin:0 }` dipertahankan; solusi
akan dibatasi `.admin-workspace` karena stylesheet App Router dapat tetap
termuat setelah navigasi (sesuai guide Next yang terpasang).

Run RED `.tools/captcha-local-ytfgnQ` mengonfirmasi jarak instruksi ke create
card Divisi belum mencapai 20px. Source kemudian memakai `.admin-section-stack`,
grid gap pada editor/form/fieldset, label gap 8px, field gap 20px dan group gap
24px, serta padding/gap khusus area aset/upload. Semua aturan baru terikat
`.admin-workspace`; tidak mengubah global/public CSS, action, schema atau data.
Status region kosong diposisikan keluar flow, bukan dihapus dari DOM, agar
tidak menghasilkan gap kosong tambahan.

Verifikasi source: **179/179 unit, lint dan typecheck lulus**. Run GREEN pertama
berhenti sebelum aplikasi karena Docker Desktop tidak aktif; `docker desktop
start` memulihkan daemon, lalu fixture gagal dibersihkan secara spesifik.
Rehearsal baru sedang menguji empat menu + Kelola, pengukuran spacing,
responsiveness dan axe pada 320/640/1440px. Tidak melonggarkan assertion,
menyalakan dummy CAPTCHA hosted atau mengubah konten pengguna.
Spacing dan Turnstile baru belum dideploy ke Preview; URL existing masih
source lama sampai hasil browser lulus dan deploy Preview berikutnya selesai.

Run `.tools/captcha-local-2g1caw` membuktikan Next start, tetapi readiness
provider tidak tersedia dan teardown tidak dapat menjangkau daemon Docker.
Tidak melakukan percobaan Docker identik ketiga. Untuk slice CSS, dibuat
`admin-layout-local.mjs`: production build lokal baru dari komponen asli
AdminShell/DivisionsAdmin/EditorialAdmin dengan props contoh inert, tanpa DB,
credential, atau Docker. Auth layout hanya diganti **di salinan temporary**,
fixture membutuhkan opt-in loopback-only dan menolak Vercel/URL Supabase.
Browser memblokir request non-GET dan origin lain. Fixture tersebut tidak
termasuk allowlist source deployment.

Kedua runner memakai helper pengukuran spacing/axe yang sama tanpa
melonggarkan assertion. Pemeriksaan copy build juga menemukan config PostCSS
belum ikut pada helper CAPTCHA lama; kini disalin agar Tailwind production
sama dengan aplikasi. **181/181 unit, lint dan typecheck lulus**; UI-only
browser proof sedang berjalan. Hasilnya tidak akan diklaim sebagai bukti
Auth/CRUD/Storage, dan teardown fixture Docker sebelumnya masih perlu
diverifikasi ketika daemon tersedia.

### Hasil akhir verifikasi spacing UI-only

Retest `.tools/admin-layout-bB46UE/result-context-fixed.json` sempat lulus
Divisi/Pengurus/Riset tetapi berhenti pada Dokumentasi: browser mencatat React
`#441`, sedangkan log server menunjukkan `Invalid record`. Penyebab terkonfirmasi
adalah path gambar fixture `/images/gibei-mark.jpg` yang bukan path legacy yang
diizinkan validator. Fixture kini mengambil `LEGACY_DOCUMENTATION_IMAGES[0]`;
validator aplikasi, Auth guard dan data hosted tidak diubah.

Fresh production build `.tools/admin-layout-xIRpX5/result.json` **lulus**:
empat menu melalui navigasi client, kembali ke ringkasan dan tautan Kelola,
12 pemeriksaan 320/640/1440px tanpa overflow/axe violation, instruction gap 24px,
dan nol page error. Screenshot Dokumentasi mobile dan Riset desktop ditinjau.
Satu percobaan sebelumnya (`admin-layout-kcMFvT`) berhenti karena lokasi tooling
axe temporary sudah tidak ada; tooling dipulihkan dari npm cache offline ke
direktori temporary di luar project, tanpa dependency project baru.
Unit **181/181**, lint dan `tsc --noEmit` diulang dan lulus.

Ini **hanya bukti UI**, bukan Auth/CRUD/upload hosted. Teardown Docker terdahulu
tetap belum diverifikasi; Production tidak berubah. Preview baru masih menunggu
deploy allowlisted source dengan Auth guard asli dan pemeriksaan HTTPS.

### Preview spacing/Turnstile terbaru

Deploy source allowlist `.tools/preview-source-XUhG18` selesai:
`https://gibei-uisi-dxipgce0y-silkiys-projects.vercel.app`.
Inspect menyatakan **Preview READY**, build Node `24.x` dan functions
`nodejs24.x`. Auth layout/page asli dicocokkan hash dan tetap `requireAdmin`;
fixture, operator env, backup dan test tooling tidak ikut source. `.env.local`
tidak berubah selama deploy. Tidak ada commit/push/merge/promote atau perubahan
konfigurasi Production.

Limited smoke `.tools/spacing-preview-smoke/result.json` membuktikan health
200/no-store, intent anonim 403, dan browser anonim `/admin` menampilkan
“Akses ditolak” tanpa menu admin. Browser berikutnya timeout saat navigasi
halaman publik, termasuk percobaan `domcontentloaded`; tidak diteruskan dengan
retry identik. **Smoke browser cloud terbaru belum lengkap**, bukan bukti
regresi aplikasi ataupun kelulusan public/login/axe terbaru.
Assertion runner awal yang mengasumsikan redirect login dikoreksi mengikuti
kontrak `AdminAccessDenied`; CSP diperiksa khusus `script-src`, bukan melarang
`unsafe-inline` pada `style-src` yang memang diizinkan kebijakan existing.

Lokasi CLI cache lama sudah tidak tersedia; Vercel CLI versi sama dipulihkan
ke tooling temporary di luar project (dependency project tidak berubah).
Kegagalan transport Playwright API awal sempat mencetak cookie proteksi Vercel
Preview dalam output error. Log sesi tersebut harus diperlakukan privat;
runner kini menyimpan diagnostik privat dan hanya mencetak pesan ringkas tanpa
header/cookie. Ini bukan token Auth Supabase. Jika log dibagikan, operator perlu
menilai pencabutan akses proteksi Preview terkait secara terpisah.

Hostname Preview baru perlu allowlist Turnstile dan uji challenge/login manusia
lagi. CRUD/upload hosted, teardown Docker terdahulu, serta seluruh gate
Production tetap terbuka.

- Restore `.tools/restore-rehearsal-lt4xp3` **lulus**: 125 fingerprint tabel
  sumber cocok, ownership managed dipertahankan, satu objek Storage dipulihkan
  lewat API dan diunduh dengan SHA-256 yang sama.
- Ketujuh migrasi dan tujuh suite SQL (**324 assertion**) lulus pada clone;
  data legacy tetap utuh. Clone/volume disposable sudah dibersihkan.
- Source diverifikasi dengan 170/170 unit dan lint sebelum runner apply
  ditambahkan. Empat tes runner transaksi terbaru dan lint juga lulus.
- Apply pertama berhenti pada parser lokal sebelum membaca credential:
  komentar pembuka migrasi pertama belum diterima. Parser diperbaiki untuk
  menerima hanya komentar baris/blank sebelum BEGIN; guard transaksi dan
  journal atomik tetap diwajibkan. SQL/hash migrasi tidak diubah.
- Apply ulang berhenti pada migrasi pertama (`invalid command \.`). Read-only
  hosted sesudah kegagalan mengonfirmasi dua history lama saja, tanpa journal
  versi pertama maupun tabel `admins`/`assets`; transaksi tidak ter-commit.
- Tes RED mereproduksi penyebab: replacement string JavaScript menafsirkan
  `$` dalam SQL journal (`$$`, `$&`, dan lain-lain). Callback replacement menjaga
  teks literal; SQL journal di-encode base64 sebagai transport agar psql tidak
  mengubah CRLF atau menafsirkan isi SQL asli. Ini encoding, bukan enkripsi.
- Restore ulang lokal sekarang menguji wrapper transaksi/journal yang sama,
  readback SQL byte-for-byte dan history legacy sebelum apply hosted diizinkan.
  Keberhasilan hosted belum diklaim. Admin, CAPTCHA hosted, Preview dan SMTP
  tetap gate terpisah.
- Restore `.tools/restore-rehearsal-jMaQuU` kemudian lulus seluruh gate:
  125 tabel, satu objek dengan SHA-256 sama, tujuh suite/324 assertion SQL,
  journal SQL asli byte-for-byte dan history legacy. Cleanup lulus; delapan
  guard/regression tests serta lint lulus sebelum rehearsal. Apply hosted
  dengan evidence baru sedang berjalan.
- Pemeriksaan environment sesudah apply dimulai mendeteksi hash `.env.local`
  berbeda dari `.tools/deployment-prep-env.sha256`. Tidak menampilkan isi,
  mengubah baseline, atau menimpa perubahan. Konfigurasi/Preview ditahan sampai
  pemilik mengonfirmasi perubahan tersebut; hash lama bukan lagi bukti
  environment saat ini unchanged.

## D1: privilege tabel eksplisit

Migrasi `20261218000000_admin_explicit_table_privileges.sql` menormalkan privilege
pada lima tabel `divisions`, `members`, `research`, `documentation`, `assets`:

- anon: SELECT;
- authenticated: SELECT, INSERT, UPDATE, DELETE;
- privilege lainnya dicabut, termasuk TRUNCATE (tidak memakai RLS),
  REFERENCES, TRIGGER dan MAINTAIN pada PostgreSQL 17.

RLS tidak dihapus/diubah. Akun non-admin tetap tidak dapat memutasi konten,
dan anon/non-admin tetap hanya melihat published. Tabel membership, counter Auth,
cleanup journal, RPC, bucket dan Storage policies tidak dibuka oleh migrasi ini.
Tidak mengubah default privileges seluruh schema atau memakai service-role app
client. Privilege kolom internal masih mengikuti kontrak sebelumnya: safe DTO
aplikasi bukan jaminan column-level privacy pada Data API.

Alasan: RLS membatasi baris, tetapi tidak memberi privilege tabel. Default
Supabase berbeda antarproject. Mematikan automatic exposure juga tidak selalu
mencabut privilege non-Data-API, sehingga sekadar menambahkan GRANT tidak cukup.
[Referensi resmi](https://supabase.com/docs/guides/database/hardening-data-api).

### Reproduksi lokal yang tersimpan di repository

Prasyarat: Node 24.22.1, Supabase CLI 3.6.0 yang telah diverifikasi, Docker dan
port 55620–55624/55629 tidak dipakai. Tidak perlu mengisi `.env.local`.
CLI bisa ditemukan melalui PATH, atau tentukan path executable lokal:

```powershell
$env:ALLOW_LOCAL_GRANTS_RESET = '1'
$env:LOCAL_SUPABASE_CLI = (Resolve-Path '.tools/supabase-cli-3.6.0/supabase.exe').Path
node tests/integration/database-grants.mjs both
```

Mode opsional: `strict` (automatic exposure off) atau `legacy` (on).
Runner membuat workdir/project/network baru, menyalin hanya migrasi dan tes,
memeriksa container/port DB, reset database disposable itu, menjalankan seluruh
SQL serial, lalu menghentikan project tersebut dan menghapus volume disposable.
Tidak memuat `.env`, linked project, project reference atau credential hosted.
Jika environment proses sudah memuat URL hosted, runner menolak sebelum CLI;
jangan menyiasati penolakan untuk menguji hosted. Gunakan shell lokal terisolasi.

Startup CLI dapat mencetak key lokal; output disimpan sebagai log privat dalam
workdir `.tools/database-grants-*` yang diabaikan Git. Jangan unggah log tersebut.
Runner tidak menghapus workdir/log untuk mempertahankan bukti; jangan mengira
file di `.tools` adalah source deployment.

### Bukti

- **RED sebelum migrasi:** runner strict pada lima migrasi lama menghasilkan
  55 assertion privilege gagal dari 119; SELECT/CRUD hilang dan privilege
  TRUNCATE/REFERENCES/TRIGGER masih tersisa. Suite existing juga berhenti pada
  permission denied. Database/volume disposable sudah dihentikan/dihapus.
- Setelah RED, tes diperluas untuk MAINTAIN PostgreSQL 17 sebelum verifikasi
  perbaikan. Tidak menghapus atau melonggarkan tes existing.
- **GREEN strict/legacy:** dua database baru menjalankan keenam migrasi dan enam
  suite SQL: **281/281 lulus pada strict**, **281/281 lulus pada legacy**.
  Termasuk 146 assertion lama yang tidak diubah dan 135 assertion privilege baru.
  Kedua stack/volume disposable sudah dihentikan/dihapus.
- **Unit/lint:** 133/133 unit tests lulus (termasuk tiga guard runner:
  opt-in reset, penolakan mode/argumen remote, dan URL hosted dari environment);
  `pnpm lint` lulus tanpa warning.

Build aplikasi dan browser baseline sebelum D1 sudah lulus pada `36c8ada`;
D1 tidak mengubah source/runtime Next. Bukti itu historis, bukan pengganti
fresh build dan browser regression setelah upload/login berubah.

### Rollback

Grant additive tetap kompatibel dengan aplikasi lama. Saat rollback aplikasi,
biarkan migrasi ini terpasang: tidak ada data/schema konten yang berubah.
Jangan mengembalikan ALL grants lama atau mencabut SELECT/CRUD pada database
aktif. Jika ada kesalahan izin, buat reviewed forward migration.

## P2: bukti signed upload karantina

Status: **LULUS end-to-end; GO untuk P3 lokal**. Fixture hanya
eksperimen, **bukan migrasi atau alur upload aplikasi yang sudah aktif**.

`tests/integration/signed-upload-quarantine.mjs` membuat stack baru sendiri pada
55721/55722, memakai migrasi repository dan fixture
`tests/fixtures/quarantine-proof.sql`, tanpa memuat `.env.local`. Runner menolak
argumen forwarded/remote dan URL hosted dari environment. Output CLI/SQL/upload
yang berpotensi sensitif hanya disimpan dalam `.tools/quarantine-proof-*`.

```powershell
$env:ALLOW_LOCAL_QUARANTINE_PROOF = '1'
$env:LOCAL_SUPABASE_CLI = (Resolve-Path '.tools/supabase-cli-3.6.0/supabase.exe').Path
node tests/integration/signed-upload-quarantine.mjs
```

Kontrol nyata membuktikan signed capability masih dapat membuat objek setelah
reservasi retired jika hanya RLS mint-time yang dipakai. Guard INSERT/UPDATE
dengan state/expiry dan row lock berhasil menolak overwrite/replay, akses
anon/non-admin, serta status claimed/retired/expired. PUT langsung hanya membawa
publishable key/capability, tidak membawa Authorization/session JWT.

**Koreksi model transaksi, berdasarkan bukti:** local Storage image
`public.ecr.aws/supabase/storage-api:v1.106.5` menjalankan permission-probe INSERT,
backend write dan final authorization/persistence secara terpisah. Lock pada
probe pertama tidak meliputi seluruh HTTP upload. Saat retirement menunggu probe
lalu menang sebelum persist, hasil aman adalah penolakan `AccessDenied` 403,
bukan keharusan upload berhasil. Respons aktual telah diperiksa: bukan deadlock
atau timeout. Tes harus membuktikan guard berlaku lagi pada persistence, tidak
sekadar menerima sembarang respons gagal.

Referensi versi:
<https://github.com/supabase/storage/blob/v1.106.5/src/storage/uploader.ts>.
Tes diperkuat dengan readback byte/hash, absence metadata dan hitungan file
backend lokal yang sebelumnya harus terbukti nonzero. Pemeriksaan backend
read-only berada dalam container disposable milik runner, bukan OS melalui SQL
atau akses backend hosted. Perilaku managed Storage hosted masih gate terpisah.
Storage versi ini memakai `STORAGE_FILE_BACKEND_PATH` (fallback legacy
`FILE_STORAGE_BACKEND_PATH`), sesuai source config versi yang sama. Jangan
mengasumsikan environment legacy masih tersedia.

Gangguan awal: Docker belum aktif sesudah restart; setelah diaktifkan, fixture
diperbaiki karena state awal `receiving` belum memiliki default. Error teardown
sekarang tidak menutupi error awal. Tidak ada guard/tes keamanan yang dilepas.
Teardown Storage bucket memerlukan SELECT dan DELETE pada
`storage.buckets`; fixture memberi kedua policy itu hanya bagi admin pada bucket
`quarantine-proof`, bukan bucket aplikasi. Verifikasi end-to-end terakhir
lulus, termasuk penghapusan semua bytes/metadata, bucket dan identitas uji,
kemudian penghentian stack dan penghapusan volumenya.

Kontrak untuk P3: state/expiry/claim disimpan di database; setiap Storage INSERT
harus memeriksa state di bawah row lock, termasuk probe dan persist terpisah;
UPDATE/overwrite tetap dilarang; retirement harus serialize dengan INSERT;
cleanup memverifikasi absence. Path final tervalidasi terpisah dari path
karantina dan tidak pernah diberi capability upload browser. Metadata intent
dan penerapan metadata aset perlu transaksi/hasil persisten agar retry tidak
melaporkan sukses palsu atau menghapus pemenang concurrent replacement.
Quota intent bukan jaminan batas byte fisik sementara dari request paralel;
batas file/provider dan kasus oversize tetap harus diuji pada P3–P6.

## P3–P6: implementasi intent dan direct upload

Migrasi ketujuh menambah journal intent persisten, tiga outstanding intent,
request-key idempotent, claim/lease, atomic create/CAS replacement dan snapshot
applied. Cleanup terkoordinasi dengan retirement, guard OLD/NEW quarantine dan
absence readback. Path dokumentasi statis dibatasi sesuai kontrak editor.
**324/324 SQL lulus pada masing-masing fresh strict dan legacy stack**.

Uji aplikasi dengan Storage nyata lulus untuk create/replay, safe DTO, replacement
identity, concurrent stale loser cleanup, invalid bytes, lost COMMIT acknowledgement,
20 MiB quarantine → final tervalidasi → public streaming → unpublish denial.
Fixture byte, metadata, identitas dan volume disposable dibersihkan.
Rerun driver terbaru juga lulus: retry sesudah PUT menemukan quarantine existing
dan melanjutkan finalisasi tanpa overwrite. Seluruh proof bytes/bucket,
identitas disposable dan volume stack sudah dibersihkan.
Rerun berikutnya menambah recovery dari proses Node baru: lease hidup tetap
dipertahankan, expired claimed/receiving ditutup, byte final/quarantine yang
terbengkalai dihapus, late finalize ditolak, dan replay cleanup idempotent.
Run lengkap termasuk skenario baru ini lulus dan stack/volumenya dibersihkan.
Skenario gangguan cleanup setelah apply juga lulus: respons partial, journal
tetap persisten, proses baru menyelesaikan cleanup tanpa menghapus byte aktif.

Browser sekarang memakai JSON kecil → signed private quarantine PUT → finalize.
Route multipart lama mengembalikan 410 setelah pemeriksaan Origin/admin; delete
tetap tersedia. CSP hanya menambahkan origin Storage yang tervalidasi pada admin.
Tes transport membuktikan byte tidak masuk request Next dan tidak ada header
Authorization pada PUT. Regresi browser produksi terbaru masih berlangsung.

Admin tetap trusted database writer menurut RLS existing; validator byte bukan
jaminan terhadap admin berbahaya yang menulis langsung ke database. Kompensasi
crash backend Storage adalah tanggung jawab provider: bukti cleanup normal lokal
bukan bukti tidak ada orphan fisik saat provider crash.

## P7–P9: CAPTCHA, readiness dan preflight

Parser menerima token opaque maksimal 2048 karakter melalui
`options.captchaToken`, menolak duplikasi/File/whitespace/control/oversize, dan
opsi required menolak token hilang. Tes ini gagal sebelum implementasi lalu
lulus setelahnya. Kebijakan konfigurasi menolak site key hilang/invalid dan
hanya mengizinkan bypass fixture dengan opt-in eksplisit, URL loopback HTTP
tanpa credentials, dan bukan Vercel.

Helper sudah disambungkan ke Server Action dan widget resmi nonce-based.
Token direset setelah percobaan, expiry/error membatalkan token, dan site key
dummy resmi ditolak pada hosted/Vercel. **Provider hosted belum diaktifkan atau
diverifikasi**. Local bypass bukan opsi deployment hosted. Rehearsal terpisah
disiapkan untuk Auth lokal dengan verifikasi Turnstile dummy yang sebenarnya.

`GET /api/health` menguji lima tabel melalui anonymous client stateless, deadline
4 detik per fetch, no-store, tanpa jumlah/config/error provider dalam respons.
Empty data sah menghasilkan 200; kegagalan menghasilkan 503. Ini bukan pemeriksaan
Auth/Storage/SMTP menyeluruh. `node scripts/check-deployment.mjs` hanya memeriksa
environment proses, tanpa membaca `.env` atau menghubungi hosted.

Unit suite terakhir: **164/164 lulus**, lint lulus; `pnpm audit --prod` tanpa
kerentanan yang diketahui, hash `.env.local` sama dengan baseline persiapan.
Fresh production build/typecheck terbaru **lulus** setelah salinan uji dipindahkan
ke drive repository. Rehearsal pertama gagal pada resolusi entrypoint webpack
lintas drive C:/D: dengan node_modules junction; perbaikan hanya pada runner,
bukan konfigurasi produksi. Rehearsal di `.tools/release-local-1agfJr` lulus
13 suite serial: security-hardening, research-articles, divisions, editorial,
divisions-browser, editorial-browser, phase3-regressions, admin-ui,
admin-login-ui, status-pages, asset-path-race, asset-recovery dan
asset-cleanup-http. Regresi publik responsive/keyboard/axe serta outage provider
nyata (503, restart kembali 200) juga lulus; stack disposable dihentikan.
Rehearsal berikutnya di `.tools/release-local-kg1AOT` juga lulus seluruhnya,
termasuk `direct-upload-browser` (14 suite serial total): browser sebenarnya
membuat/mengganti image 5 MiB dan PDF 20 MiB, exact-byte readback/stream,
request Next kecil dan PUT quarantine tanpa session Authorization/cookie.
Build/typecheck, public responsive/keyboard/axe dan outage/restart readiness
kembali lulus; stack disposable dihentikan.

Rehearsal CAPTCHA memastikan container Auth benar-benar mengaktifkan Turnstile
dan menolak missing token. Secret dummy always-pass menerima token sembarang
nonempty pada verifikasi nyata; jangan menafsirkan dummy ini sebagai bukti
validasi produksi. Runner diperbaiki untuk menguji failure dengan dummy
always-fail terpisah; browser/failure rehearsal terbaru belum selesai.

Runbook operasional tersedia di [deployment-runbook.md](deployment-runbook.md).
Pemisahan schema/content/Auth/Storage, backup Free off-site, restore ke target
baru dan rollback aplikasi kompatibel dijelaskan; keputusan owner/RPO/RTO dan
rehearsal restore hosted tetap belum dipenuhi.

## Gate berikutnya

- P5–P6: fresh-process/lease recovery dan regresi browser maksimum.
- P7–P8: verifikasi widget + provider enforcement untuk Free, bukan klaim hook berbayar
  atau cooldown akun identik; CSP/HttpOnly tetap dijaga.
- P9–P11: readiness/preflight, runbook backup/restore/migrasi/rollback,
  observability owner dan seluruh regresi lokal.
- P12–P13: izin hosted terpisah, Vercel Preview + Supabase staging, HTTPS,
  Storage trigger compatibility, max upload/stream, direct Auth CAPTCHA/rate
  limits, SMTP/recovery, restore rehearsal dan persetujuan cutover produksi.

## Pemeriksaan situs deployed — 19 Desember 2026

Dengan izin pemilik, hanya GET read-only dilakukan pada
`https://gibei-uisi.vercel.app`; tidak ada login, mutasi atau pengujian serangan.
Beranda 200 dengan konten contoh/pratinjau; `/admin/login` 200 dan form login
terlihat, tanpa widget Turnstile pada respons yang diperiksa. CSP nonce,
anti-framing, nosniff dan HSTS tersedia. `/api/health` masih 404.
Ini menunjukkan fitur readiness/CAPTCHA baru belum tampak pada deployment
tersebut; bukan bukti schema/RLS/Auth/Storage hosted sudah sesuai.

Supabase project yang tersedia belum diperiksa untuk migration history,
private quarantine/guard compatibility atau konfigurasi CAPTCHA/SMTP.
Karena push ke branch terhubung dapat memicu deploy otomatis, jangan push release
ke branch production sebelum urutan migrasi/config dan gate lokal tersisa
dipenuhi. Local commit sendiri biasanya tidak memicu Vercel tanpa push, tetapi
integrasi aktual pemilik tetap harus diperiksa.

### Inspeksi Supabase read-only yang diizinkan pemilik

Project dari MCP cocok dengan URL yang dikonfigurasi di `.env.local`
(dibandingkan tanpa mencetak key/secret); belum membuktikan environment Vercel
menunjuk project yang sama. PostgreSQL hosted: 17.12.

- History hanya `20261026101710_database_foundation` dan
  `20261130145255_create_site_content`. Ketujuh versi migrasi repository belum
  tercatat.
- `public` memiliki `site_admins` dan `site_content` dengan RLS aktif. Ini schema
  lama, bukan `admins`, `divisions`, `members`, `research`, `documentation`,
  `assets`, `asset_object_lifecycle` atau `asset_upload_intents`: delapan relasi
  yang diperiksa tersebut semuanya belum ada.
- Bucket `admin-assets`/`admin-quarantine`, RPC `is_admin`/intent/lifecycle yang
  diperiksa, privilege content-table dan trigger Storage aplikasi belum ada.
- GET Auth settings dengan publishable key: `disable_signup=true`,
  anonymous users=false, email=true, phone=false, mailer autoconfirm=false.
  Endpoint ini tidak membuktikan CAPTCHA, SMTP produksi, redirect allowlist,
  native rate limits atau pengaturan hook; semuanya tetap unverified.
- Coverage advisor security/performance/health complete. Ada warning
  `public.rls_auto_enable()` SECURITY DEFINER executable oleh anon/authenticated
  (temuan advisor, **tidak dipanggil/diuji eksploitasi**), leaked-password
  protection nonaktif, serta info FK/index pada objek existing. Jangan menghapus
  index atau mengubah schema lain dari project ini berdasarkan persiapan app.

Tautan advisor:
[SECURITY DEFINER anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable),
[authenticated](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable),
[password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
Ketersediaan fitur password protection harus dicocokkan dengan paket Free;
jangan mensyaratkan upgrade berbayar tanpa keputusan pemilik.

Kesimpulan: **belum kompatibel untuk release aplikasi ini**. Setelah izin mutasi
terpisah, perlu backup/inventory, mapping history lama tanpa reset/drop data,
penerapan migrasi yang direview serta konfigurasi Auth/Storage dan akun admin.
Belum ada migrasi/config/data hosted yang diubah; tidak ada percobaan login.
Hasil lokal terbaru juga masih memiliki blocker harness CAPTCHA:
axe meminta explicit `browser.newContext()`; bukan bukti kegagalan provider atau
bukti tes CAPTCHA sudah lulus. Test harness perlu diperbaiki di tahap lokal.

### Izin implementasi hosted dan gate backup

Pemilik kemudian mengizinkan backup, penerapan migrasi yang direview dan
konfigurasi Auth/Storage secara keseluruhan. Ini tidak dipakai sebagai izin
reset/drop data, layanan berbayar, commit/push atau deploy otomatis.

Inventory metadata read-only sebelum backup: 80 tabel schema `payload`, 2 tabel
`public`, 1 tabel `gibei_meta`, 1 pengguna Auth, 1 bucket dan 1 objek Storage.
Jangan menganggap project kosong atau menghapus schema lama.

**Terhenti sebelum mutasi hosted:** credential yang tersedia hanya URL dan
publishable key. Tidak ada connection URL DB atau token management pada
environment/file lokal yang diperiksa. Tool MCP yang tersedia tidak menyediakan
backup/export lengkap atau pengaturan Auth/SMTP. Migration access bukan bukti
backup bisa dilakukan. Belum ada backup lengkap atau restore rehearsal.
Production Turnstile site key juga belum dikonfigurasi secara lokal; secret
Turnstile/SMTP harus disiapkan melalui kanal operator aman, bukan chat/Git.

Untuk lanjut: operator menyediakan koneksi DB melalui environment/secret manager
khusus backup di luar `.env.local`/repository, atau menjalankan backup resmi
sendiri dan mengonfirmasi manifest/restore evidence. Byte objek Storage wajib
dicadangkan terpisah dari dump DB. Pengaturan Auth/Turnstile/SMTP memerlukan
akses management yang sesuai atau tindakan operator di dashboard. Jangan
menjalankan migrasi hanya karena SQL tool dapat melakukannya.

Pemilik memilih **environment operator**. Nama variabel yang diminta tanpa
nilainya: `SUPABASE_BACKUP_DB_URL`, `SUPABASE_ACCESS_TOKEN`,
`TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `SMTP_HOST`, `SMTP_PORT`,
`SMTP_USER`, `SMTP_PASS`, `SMTP_ADMIN_EMAIL`, `SMTP_SENDER_NAME`.
Variabel ini bukan environment aplikasi Vercel dan tidak boleh diberi prefix
`NEXT_PUBLIC_` untuk nilai privat. Pengecekan berikutnya harus mencetak hanya
presence/hasil aman, tidak isi token atau respons konfigurasi yang memuat secret.

Review collision tambahan (read-only): tidak ada existing fungsi public dengan
nama `is_admin`, `set_updated_at`, `hook_password_verification_attempt`.
Schema `private` sudah ada dengan dua helper legacy; authenticated sudah
memiliki USAGE sebelumnya. Trigger DDL `ensure_rls` juga ada. Migrasi tetap
harus diuji terhadap snapshot existing project, bukan hanya database kosong.
Perbaikan harness axe memakai explicit browser context sudah dibuat. Rerun
membuktikan script/frame Turnstile dimuat tanpa request failure dan token dummy
diterima widget, tetapi audit axe menemukan `aria-prohibited-attr` pada 320px:
host `<div aria-label>` tidak memiliki role yang boleh diberi accessible name.
Reproduksi minimal browser juga gagal pada markup tersebut. Perbaikan minimum
menambahkan `role="group"`; reproduksi minimal setelahnya lulus tanpa violation.
Tes integrasi kini juga memeriksa named group. Fresh production CAPTCHA/browser
rehearsal setelah perbaikan **lulus**: nonce/CSP memuat widget nyata,
320/640/1440px tanpa axe violation, missing-token action denial, reset challenge
dan login HttpOnly berhasil. Auth lokal menolak missing token; konfigurasi
dummy always-fail menolak invalid/dummy token melalui direct Auth. Unit
164/164 dan lint juga lulus. Secret dummy always-pass tetap bukan bukti
validasi key produksi: enforcement production-key adalah gate hosted terpisah.

### Pembaruan akses operator — 22 Desember 2026

File privat `.tools/deployment-operator.env` tersedia dan dapat diparse.
Connection URL DB memiliki format yang sesuai, cocok dengan project target,
dan memakai direct/session port; ini **belum merupakan tes konektivitas DB atau
backup yang selesai**. Token operator berhasil GET konfigurasi Auth (200);
nilai credential tidak ditampilkan.

Konfigurasi saat diperiksa: CAPTCHA disabled, pilihan provider tersimpan hCaptcha,
custom SMTP host belum diisi, signup tetap disabled. Site/secret Turnstile dan
seluruh input SMTP belum tersedia di file operator. Belum ada PATCH Auth,
migrasi, backup/restore atau deployment dalam pemeriksaan ini.

### Backup dan rehearsal clone dimulai — 22 Desember 2026

Pemilik mengizinkan kelanjutan backup/restore/migrasi dan uji staging; SMTP
disepakati menyusul untuk staging, tetap gate email/recovery produksi.
Docker Desktop yang belum aktif dihidupkan. Tool PostgreSQL lokal 17.12
dicocokkan dengan hosted. Backup menggunakan directory baru di `.tools` dengan
ACL owner/SYSTEM-only, opt-in dan explicit project reference, bukan app/CI task.
Credential tidak ditempatkan dalam argv Docker atau output; PG connection
disampaikan sebagai environment khusus container sementara.

Percobaan pertama berhenti pada CA certificate verification, tanpa dump/migrasi.
CA resmi `prod-ca-2021.crt` diambil melalui HTTPS dari host download Supabase,
kemudian dipakai read-only dengan `sslmode=verify-full` tetap aktif.
Percobaan kedua berhasil melewati koneksi/inventory, lalu berhenti karena
endpoint konfigurasi PostgREST salah (404). Endpoint diperbaiki berdasarkan
referensi resmi menjadi `/v1/projects/{ref}/postgrest`. Backup diulang;
belum boleh dianggap lengkap sampai manifest dan result menyatakan berhasil.

`scripts/backup-hosted.mjs` mengekspor archive DB, role definitions tanpa role
password, config provider, fingerprint data sebelum/sesudah dan semua byte
Storage dengan manifest SHA-256. Vault berisi secret memblokir alur ini sampai
root-key recovery dipersiapkan terpisah. Source yang berubah selama backup juga
memblokir keberhasilan, bukan dilewati.
`scripts/restore-hosted-local.mjs` dirancang hanya untuk stack baru 55921/55922:
verifikasi artifact, restore logical data, compare fingerprint, upload/download
byte Storage, lalu migrasi/SQL tests di clone sambil menjaga data legacy.
Implementasi awal memakai `--no-owner`; opsi ini kemudian ditemukan tidak cocok
untuk menjalankan layanan Auth/Storage (lihat hasil diagnostik di bawah) dan
sudah dihapus dari runner.
Belum ada apply migrasi/Auth PATCH/Storage mutation ke hosted dalam tahap ini.

Backup berikutnya **berhasil** di
`.tools/hosted-backup-2026-12-22T02-31-18-268Z-75d438a4`: archive DB mencakup
125 tabel, role definitions, provider configs, 1 objek Storage dan manifest
checksum. Fingerprint source sebelum/sesudah cocok; Vault secret count nol.
Ini backup lokal ber-ACL terbatas, **belum bukti restore berhasil atau salinan
off-site terenkripsi**. Empat guard tests backup/restore dan lint lulus.

Restore pertama di `.tools/restore-rehearsal-ykzEsv` berhenti saat role lokal
`postgres` mencoba membuat reserved role `supabase_realtime_admin`; stack
disposable dibersihkan. Runner diperbaiki untuk memakai `supabase_admin` hanya
pada platform-restore lokal, lalu menguji migrasi app sebagai `postgres`.
Tidak menaikkan privilege atau memodifikasi role hosted. Rehearsal diulang.
Percobaan berikutnya (`.tools/restore-rehearsal-TxflHc`) berhasil melewati
referensi role, tetapi koneksi server lokal terputus saat restore DDL. Archive
TOC tetap dapat dibaca dan checksum artifact cocok. Log server sebelum teardown
ditambahkan untuk satu reproduksi diagnostik; penyebab belum disimpulkan dan
restore tidak dilabeli berhasil. Seluruh stack percobaan yang selesai sudah
dihentikan/dihapus. Migrasi hosted tetap ditahan sampai gate restore lulus.

Vercel CLI yang sudah terautentikasi berhasil melakukan inspeksi read-only atas
deployment dan project `gibei-uisi`. Deployment sekarang Ready/production.
Default project Node 26.x, sedangkan package aplikasi meminta 24.x; pemilihan
runtime cloud harus dikonfirmasi dari build Preview, bukan diasumsikan dari
default dashboard. Tidak ada project link/deploy/environment mutation pada
inspeksi tersebut.

Reproduksi diagnostik (`.tools/restore-rehearsal-HSRncL`) berhasil mencocokkan
125 fingerprint tabel, tetapi Auth/Storage gagal hidup. Log DB menunjukkan
permission denied pada `auth.schema_migrations` dan `storage.migrations`:
`--no-owner` mengganti owner managed tables. Source read-only mengonfirmasi
owner aslinya `supabase_auth_admin` / `supabase_storage_admin`. Runner kini
mempertahankan ownership dari archive dan memeriksa empat tabel inti sebelum
restart layanan; tidak menambah GRANT luas sebagai jalan pintas. Rerun berjalan.
Reproduksi berikutnya (`.tools/restore-rehearsal-TeFfB8`) menangkap akar gangguan
koneksi: worker `pg_net 0.20.4` lokal mengalami signal 11 setelah database
`postgres` dihapus/dibuat ulang. Runner tidak lagi memakai database-level
`--create`/DROP DATABASE. Ia mempertahankan database/extension platform lokal,
memulihkan schema/data snapshot pada stack disposable yang sama, serta tetap
memeriksa seluruh tabel sumber dan ownership managed tables. Extra tables hanya
boleh berasal dari baseline platform lokal, bukan schema aplikasi.
Rehearsal metode baru sedang dijalankan; belum dianggap sukses sebelum selesai.

Context Vercel ditautkan hanya di subfolder privat backup, bukan repository
root. Environment Production dibaca ke file privat: URL dan publishable key
Supabase belum diisi pada project tersebut. Ini mengonfirmasi beranda Ready
bukan bukti koneksi database. Tidak ada environment production yang ditulis.

Review restore berikutnya menemukan guard event trigger Supabase: trigger
legacy `ensure_rls` dan fungsinya dimiliki `postgres` (non-superuser). Tahap
pemulihan trigger itu dipisahkan untuk dijalankan sebagai owner asli; trigger
platform milik `supabase_admin` tetap dipulihkan sebagai owner platform.
Tidak mengganti fungsi, ownership sumber atau melemahkan guard agar restore lolos.

Pengaman tambahan untuk data privat: dokumentasi CLI menyatakan runtime Docker
mempublikasikan service ports ke semua interface. Runner kini merekreasi hanya
container DB/Kong milik project disposable baru dengan volume/network/config
yang sama dan binding `127.0.0.1`, lalu memverifikasi binding sebelum restore.
Stack percobaan terdahulu sudah dihapus; tidak ada pemeriksaan akses LAN
historis, jadi tidak mengklaim exposure sebelumnya sudah diaudit.
Enam guard tests backup/restore/loopback lulus. Unit suite lengkap sebelumnya
168/168 dan lint lulus; dua loopback tests baru belum termasuk jumlah tersebut.
Rerun integrasi dengan pemisahan event trigger dan loopback guard berjalan.

Pemilik memilih verifikasi akun Auth existing untuk admin operasional.
`ADMIN_USER_ID` harus diisi dengan UUID akun yang telah diverifikasi di dashboard;
belum ada membership yang ditambahkan atau password yang diubah.

Status diagnostik saat ini: metode DROP DATABASE dan restore `--no-owner`
ditolak berdasarkan log nyata, tidak akan dicoba kembali. Run
`.tools/restore-rehearsal-Mz99T0` melewati loopback guard dan seluruh 125
fingerprint, tetapi health Auth gagal tanpa error DB yang relevan. Runner
ditambah preflight health sebelum memasukkan data dan log semua service.
Rebind sekarang mempertahankan IP internal serta seluruh alias DNS asli
container, selain config/volume, agar consumer yang dibuat CLI tidak memakai
alamat peer lama. Hipotesis jaringan ini sedang diverifikasi; tidak dianggap
penyebab pasti sebelum hasil nyata. Jika kategori kegagalan yang sama berulang,
hentikan variasi trial-and-error dan gunakan bukti service untuk menentukan
strategi/platform yang berbeda sebelum melanjutkan hosted.

Sesudah circuit-breaker dan arahan pemilik, diagnosis baseline-only dari log
`.tools/restore-rehearsal-dh8fBd` memastikan Auth sudah start di port internal
9999. Gateway Kong berulang kali gagal dengan `ssl_cert: no such file at
/home/kong/localhost.crt`, sehingga host mendapat ECONNREFUSED. CLI menyalin
file Kong ke writable layer, bukan volume; recreate container kehilangan file
tersebut walau volume/env/network dipertahankan. Hipotesis "Auth tidak sehat"
tidak tepat untuk baseline ini.

Rebind kini menyimpan `/home/kong` sebagai tar privat dengan metadata permission,
mengembalikannya sebelum container start, lalu menghapus tar sementara miliknya
sendiri. Private key lokal tidak dibaca/ditampilkan. Ini tidak mengganti
certificate/key hosted atau menonaktifkan TLS. Rehearsal baru dijalankan;
preflight health harus lulus sebelum data backup dimasukkan.

Run `.tools/restore-rehearsal-EpFFNZ` melewati preflight health setelah file Kong
dipertahankan, loopback guard, seluruh fingerprint data dan managed ownership.
Restart multi-container kemudian gagal dengan Docker `Address already in use`
untuk gateway: peer dinamis dapat mengambil kembali alamat gateway yang sedang
berhenti. Runner kini menjalankan gateway terlebih dahulu dalam panggilan Docker
terpisah, lalu peers; tidak mengandalkan urutan argumen start paralel. Verifikasi
restore/Storage/migrasi masih berlangsung dan belum dilabeli lulus seluruhnya.
Pemeriksaan presence file operator saat ini: `ADMIN_USER_ID` belum diisi;
tidak ada membership admin yang dibuat.

Run `.tools/restore-rehearsal-CQfyiY` melewati baseline, loopback, restore data
dan restart gateway, lalu upload Storage mendapat gateway 502/upstream
connection-refused: readiness hanya Auth belum cukup. Runner sekarang menunggu
Auth, listener Storage (`/status`) dan REST masing-masing 200 sebelum operasi
data. Endpoint Storage dikonfirmasi dari source resmi `storage-api:v1.106.5`;
tidak memakai delay tetap atau menganggap upload HTTP gagal sebagai sukses.
Error SDK jika terjadi berikutnya disimpan secara privat untuk diagnosis,
tanpa menampilkan credential atau mengulang payload secara buta.
Verifikasi source terbaru setelah perubahan runner: **170/170 unit tests dan
lint lulus**, tanpa skip/suppression baru. Rehearsal penuh masih menunggu hasil.
