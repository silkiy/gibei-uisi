# Perbaikan audit 31 Desember 2026

**Ship / Deploy tetap HOLD.** Ini tindak lanjut atas
[audit awal](project-audit-2026-12-31.md). Perubahan lokal yang sudah ada
dipertahankan; tidak ada commit, push, konfigurasi/migrasi hosted atau deployment.

**Status:** lima temuan Required A01–A05 sudah diperbaiki dan regresi terkait
lulus. Tindak lanjut optimasi font kini menghasilkan skor Chromium default repo
**91 / 92 / 92, median 92**, sehingga budget minimal 90 lulus. Bukti source dan
pengujian baru ada di [laporan optimasi performa](performance-optimization-2026-12-31.md).
Verifikasi hosted dan aksesibilitas manual tetap terpisah; Ship/Deploy HOLD.

## Penyelesaian temuan utama

| ID | Perubahan | Verifikasi |
| --- | --- | --- |
| A01 | `.env.example` dan README memuat site key, hostname, CAPTCHA provider, satu admin dan restart. `env.example` lama menjadi pointer. Bypass hanya untuk fixture. | Unit kebijakan CAPTCHA lulus; regresi widget/Auth lokal melalui `test:captcha`. Setup key/hostname hosted tetap membutuhkan lingkungan pemilik. |
| A02 | Script tes aktif, tooling dipatok di manifest/lockfile, panduan v2 menggantikan panduan Payload yang diarsipkan, CI lokal ditambahkan. Runner rilis memilih blok loopback bebas dan child fixture memverifikasi origin run yang tepat. PostCSS dan gitignore disalin eksplisit. | 186 unit lulus; frozen install pada node_modules baru dan typecheck salinan bersih lulus. Regresi lengkap dicatat setelah run final. |
| A03 | Patch transitif `js-yaml 4.3.3`, `minimatch 11.0.31`, dan glob matcher; lifecycle dependency diblokir. Tooling baru dipatok, termasuk Pa11y 10.0.0. | Native audit seluruh dependency **0 advisory**, audit produksi **0 advisory**, tanpa muted/ignore advisory. |
| A04 | Metadata login, Ringkasan dan empat menu mempunyai judul dokumen yang membedakan tujuan halaman; admin juga noindex. | Unit judul menu/invalid route lulus; browser menguji judul setelah navigasi Next Link dan login. |
| A05 | Hero dan Tentang memakai `src/content/site-location.ts`, mengikuti koreksi Kampus A yang sudah ada pada working tree pemilik. | Regresi Hero memeriksa lokasi yang sama di desktop dan mempertahankan CTA keyboard. |

Tooling browser normal kini berasal dari dependency repo, bukan modul di cache
pribadi. Chromium dipasang lewat perintah Playwright yang eksplisit. Runtime
aplikasi tidak mendapat dependency audit/browser baru; semuanya devDependencies.

Pa11y 9 menambah advisory transitif pada downloader browser. Setelah membaca
[catatan rilis Pa11y 10](https://github.com/pa11y/pa11y/releases/tag/10.0.0),
tooling ini dinaikkan ke 10.0.0 yang kompatibel Node 24. Native audit final bersih.
Tidak dilakukan force-fix lintas major terhadap dependency runtime aplikasi.

## Rekomendasi tambahan

- Handler multipart lama dipisah ke `legacy-asset-upload.ts` untuk fixture dan
  coverage historis. `asset-upload.ts` kini hanya memuat delete/cleanup live dan
  kontrak dependency bersama. Production POST/PUT tetap menggunakan intent atau
  penolakan legacy; tidak membuka kembali endpoint lama. Assertion lama tetap ada.
- Bidang putih Hero kini berisi komposisi teks informatif. Tidak ditambahkan
  gambar, sesuai kontrak Hero yang sudah diuji. Role gambar kosong dihapus.
- Rehearsal menyalin PostCSS dan gitignore; tidak mengandalkan konfigurasi parent.
- Pengukuran performa dapat diulang melalui `pnpm test:metrics`: Pa11y HTMLCS,
  tiga Lighthouse mobile dan median budget 90 pada origin loopback.
- Caching publik/aset dan rendition tidak diubah tanpa bottleneck yang terukur.
  No-store dan pemeriksaan referensi saat serving dipertahankan agar unpublish
  tetap mencabut akses. Pagination/skala data dan foto asli tetap perlu profil
  dataset representatif; hasil fallback tidak menjadi bukti performa data asli.
  Panduan editor kini menjelaskan ukuran foto web, kompresi sebelum upload,
  pengukuran Network dan kapan pertumbuhan daftar memerlukan pagination.

## Verifikasi dan batas

Log lokal ada di `artifacts/audit-fixes-*`; hasil runtime rilis ada pada workdir
baru `.tools/release-local-*`. File akun dan log provider bertanda private tetap
diabaikan Git, tidak dimasukkan ke workflow artifact atau laporan ini.

Frozen install memakai checkout source allowlist tanpa `.env.local`, tanpa
node_modules sebelumnya, dan store package milik workspace. Install mengacu
pada lockfile dengan scripts diblokir; 186 unit dan typecheck berjalan dari
salinan tersebut. Source salinan diperbarui dengan import tipe yang tertinggal
saat pemisahan handler; typecheck sesudah koreksi lulus.

Workflow `quality.yml` diperiksa sebagai YAML, seluruh action dipatok SHA,
permission hanya `contents: read`, dan perintah hanya menguji stack lokal.
Kontrak input versi action Supabase dicocokkan dengan source resmi. Job GitHub
belum dieksekusi karena tidak ada push atau pemicu workflow dari sesi ini.

Pembaca layar nyata, zoom browser dan iframe CAPTCHA produksi belum disertifikasi.
Hosted HTTPS/SMTP/recovery, domain/key nyata, kuota, backup off-site/retention,
owner alert dan cutover tetap merupakan gate tersendiri. Batas ini tidak diubah
menjadi klaim lulus hanya karena tes lokal lulus.

## Hasil run final

| Pemeriksaan | Hasil |
| --- | --- |
| Unit | **186 pass**, tanpa fail/skip |
| ESLint source final | **PASS**, tanpa warning |
| Fresh production build, typegen, TypeScript | **PASS** pada snapshot rilis final |
| Regresi HTTP/CRUD/security/browser | **14 suite PASS**, termasuk metadata admin setelah Next Link |
| Beranda | Responsive/keyboard/axe, Hero tanpa gambar dan lokasi bersama **PASS** |
| Health outage/restart | **503 → 200 PASS** |
| SQL strict + legacy | **7 suite / 324 assertion PASS per mode** |
| Intent/quarantine/recovery | **PASS**, termasuk streaming 20 MiB dan unpublish denial |
| Native audit terbaru | **0 advisory** seluruh dependency dan produksi |
| CAPTCHA setelah koreksi race test | **PASS**, widget/Auth nyata lokal dan simulasi callback/keyboard |
| Pa11y HTMLCS beranda/login fallback | **0 temuan** pada kedua browser; form login nyata juga diuji axe pada suite CAPTCHA |
| Lighthouse Chrome 159, tanpa provider saat build/start | **92 / 96 / 95**, median **95**, budget >=90 **PASS** |
| Lighthouse Chromium 156 sebelum optimasi font, tanpa provider saat build/start | **88 / 89 / 91**, median **89**, budget >=90 **FAIL**; tetap exit nonzero |
| Lighthouse Chromium 156 sesudah optimasi font, tanpa provider saat build/start | **91 / 92 / 92**, median **92**, budget >=90 **PASS** |

`artifacts/audit-fixes-all-final.log` mencatat bahwa command `test:all` sempat
berakhir nonzero pada assertion simulasi CAPTCHA yang membaca tombol sebelum
commit React. Verifikasi widget/Auth nyata pada run itu sudah lulus. Tes
simulasi diperbaiki dengan menunggu status DOM dan memeriksa token kosong;
assertion disable/penolakan token tetap dipertahankan. Hasil rerun suite CAPTCHA
dicatat terpisah di `artifacts/audit-fixes-captcha-final.log` dan **lulus**. Suite
lain tidak diulang karena perubahan terakhir hanya sinkronisasi assertion tes
CAPTCHA; source aplikasi tidak diubah pada perbaikan race tersebut.

Percobaan rerun awal terhenti sebelum perintah dieksekusi karena pemeriksaan
persetujuan otomatis gagal akibat batas penggunaan. Setelah pemilik meminta
lanjut, pemeriksaan persetujuan berhasil dan pengujian dimulai kembali.

## Performa: hasil pembanding dan gate tersisa

Seluruh run baru memakai Lighthouse 13.9.1 dengan default mobile simulation dan
CPU slowdown 4×. Tidak ada threshold yang diturunkan, retry untuk mencari skor
hijau, atau hasil gagal yang dibuang. Pengukuran terakhir serial, sesudah build
dan semua suite browser selesai serta Docker Desktop dihentikan.

| Skenario | Browser | Skor tiga run / median | LCP / CLS median | TBT median | Bukti |
| --- | --- | --- | --- | --- | --- |
| Audit awal historis | Chrome 159 | 93 / 83 / 95 → **93** | 1,12 s / 0,00038 | 305,5 ms | `artifacts/project-audit-20261231/metrics.json` |
| Source baru, tanpa provider saat build/start | Chrome 159 | 92 / 96 / 95 → **95** | 1,06 s / 0,00038 | 257,5 ms | `artifacts/local-metrics/run-ag4ht1/result.json` |
| Source baru, tanpa provider saat build/start | Chromium 156 default repo | 88 / 89 / 91 → **89** | 1,11 s / 0 | 425,5 ms | `artifacts/local-metrics/run-Kq6wOz/result.json` |
| Build integrasi baru, provider lokal sudah mati | Chrome 159 | 79 / 82 / 81 → **81** | 1,01 s / 0 | 385 ms | `artifacts/local-metrics/run-VMbPKl/result.json` |
| Build integrasi baru, provider lokal sudah mati | Chromium 156 | 70 / 65 / 65 → **65** | 1,25 s / 0 | 1381 ms | `artifacts/local-metrics/run-xStWQn/result.json` |

Build integrasi membawa URL Supabase lokal dari **waktu build**. Menghapus
environment saat `next start` tidak menghapus nilai `NEXT_PUBLIC_*` yang sudah
di-inline. Raw Network pada run Chrome provider-mati mencatat respons dokumen
sekitar **7,06 s** sebelum fallback, yang menaikkan Speed Index menjadi sekitar
11,33 s. LCP simulasi sekitar 1 s pada run itu tidak berarti pengguna menerima
halaman dalam 1 s. Nilai build-time ini menjelaskan mengapa run integrasi yang
provider-nya sudah dihentikan tidak setara dengan build tanpa provider.

Snapshot tanpa provider dibuat dari source final yang sama, dengan allowlist
source, tanpa `.env.local`, serta provider env dihapus **sebelum build**.
Build dan TypeScript lulus; provenance tersimpan pada
`artifacts/audit-fixes-fallback-build.json`. Pada skenario ini TTFB observasi
median Chrome **457 ms**, Speed Index **1,48 s**, dan Pa11y beranda/login memberi
nol temuan. Pa11y login tanpa konfigurasi mencakup tampilan konfigurasi/fallback;
bukti form login berkonfigurasi berasal dari suite CAPTCHA, bukan benchmark ini.

Run awal bersamaan dengan suite browser (median 72 Chromium, TBT 1840 ms), serta
percobaan build lama pada Chromium (median 80), tetap disimpan. Konfigurasi
provider saat build lama tidak dibangun ulang untuk percobaan tersebut, sehingga
hasil itu tidak dipakai sebagai pembuktian regresi source. Profil source baru
tanpa provider pada Chromium memperlihatkan Style & Layout sekitar **865 ms**
dan evaluasi script sekitar **579 ms**; long task terpanjang sekitar **428 ms**
berada pada chunk framework yang juga identik hash-nya pada build audit awal.
Forced-reflow insight tidak mengatribusikan stack aplikasi. Data ini belum
menetapkan satu fungsi aplikasi sebagai penyebab selisih antar-browser.

Pada run sebelum optimasi tersebut, budget default repo belum lulus. Tindak
lanjut profil kemudian menemukan preload font yang hilang pada build Windows
ini. Optimasi pemuatan font menurunkan median Style & Layout dari **799,7 ms**
ke **310,4 ms** dan meluluskan budget dengan median **92**; raw hasil baru ada
di `artifacts/local-metrics/run-9pbQv7/`. Detail perubahan dan regresi tercatat
di laporan optimasi yang ditautkan di atas. Cache immutable hanya berlaku pada
dua font publik dengan fingerprint, bukan aset admin atau konten publik yang
harus dapat dicabut. Sasaran diagnostik TBT <=200 ms belum tercapai; median baru
**360 ms**. Tidak ada perubahan multiplier CPU, data INP lapangan/CrUX, atau
bukti dataset/provider hosted. Uji aksesibilitas manual dan verifikasi hosted
tetap merupakan gate sebelum Ship.

Cleanup final: semua stack dummy telah teardown; Docker Desktop yang dinyalakan
untuk pengujian dihentikan kembali tanpa force. Wrapper menghentikan server
metrics miliknya pada blok `finally`, termasuk ketika budget gagal. Snapshot,
raw report dan log lokal dipertahankan sebagai bukti, tanpa mengunggahnya.
