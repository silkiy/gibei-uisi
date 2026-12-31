# Audit proyek sebelum Ship / Deploy — 31 Desember 2026

**Keputusan: REQUEST CHANGES; Ship / Deploy tetap HOLD.**

Ini laporan baseline sebelum perbaikan. Status tindak lanjut dan hasil pengujian
source baru ada di [laporan perbaikan](project-audit-remediation-2026-12-31.md).

Audit terhadap working tree branch `chore/vercel-supabase-free-readiness`, HEAD
`36c8ada`, termasuk perubahan lokal yang sudah ada sebelum audit. Hasil ini
bukan persetujuan merge, push, migrasi hosted, atau deployment. Source aplikasi,
dependency manifest/lockfile dan perubahan pemilik tidak diperbaiki oleh audit.

## Cakupan dan metode

- Mengikuti `using-agent-skills`, `code-review-and-quality`, `code-simplification`,
  `security-and-hardening`, `performance-optimization`, dan
  `accessibility-engineering`.
- Lima persona yang diminta tersedia pada paket `agent-skills` 0.6.22:
  `code-reviewer`, `test-engineer`, `security-auditor`,
  `web-performance-auditor`, dan `accessibility-auditor`. Kriteria masing-masing
  diterapkan dalam sesi audit ini; tidak ada klaim review independen multi-agent.
- Stack: Next.js **16.4.6**, React **19.3.1**, Supabase SSR **0.12.7**,
  supabase-js **2.119.2** dari lockfile. Verifikasi memakai Node **24.22.1**
  lokal dan pnpm **10.24.0**; Node default shell 25.1.0 berbeda dari engine proyek.
- Membaca guide Next yang terpasang tentang Proxy, CSP dan data security.
  Meninjau halaman publik/detail/status, empat menu admin, login/CAPTCHA,
  Server Actions, endpoint aset/health, validator/DAL, lifecycle/intent upload,
  tujuh migrasi, suite tes, dan runbook/script operasional.
- Batas kepercayaan: browser → action/route; app → Auth/PostgREST/Storage;
  published DTO → publik; operator → backup/migrasi/deployment. Aset yang
  dilindungi: sesi, hak admin, draft, file privat, integritas referensi dan data.
- Build dan browser memakai salinan allowlist lokal tanpa `.env.local`.
  Fixture database berisi data dummy pada stack baru; database hosted dan
  credential operator tidak dipakai. Tidak dilakukan pentest eksternal,
  cryptanalysis, load test, atau pengiriman recovery email.

## Temuan yang perlu ditindaklanjuti

### A01 — Required / P2: petunjuk setup tidak memenuhi konfigurasi login baru

**Lokasi:** `.env.example:1`, `README.md:74`,
`src/lib/security/auth-captcha.ts:20`, `src/app/admin/login/LoginForm.tsx:33`.

Template dan langkah koneksi Supabase hanya meminta URL dan publishable key.
Resolver login sekarang juga memerlukan konfigurasi CAPTCHA yang valid. Mengikuti
langkah README tersebut menghasilkan `captcha.kind = unavailable`; fieldset dan
tombol login dinonaktifkan. Kondisi gagal ini memang ditangani dengan aman,
tetapi jalur setup yang didokumentasikan tidak cukup untuk menggunakan admin.

**Perbaikan:** selaraskan template dan README dengan runbook: site key publik,
hostname widget, serta konfigurasi CAPTCHA di Supabase Auth. Pisahkan instruksi
fixture loopback dari setup hosted; jangan menjadikan bypass lokal sebagai default.
Verifikasi fresh setup dari dokumentasi saja dan pastikan login dapat digunakan.

### A02 — Required / P2: pengujian belum dapat direproduksi dari kontrak repo

**Lokasi:** `package.json:10`, `docs/testing.md:3`, `README.md:137`,
`tests/integration/release-local.mjs:25`.

- `docs/testing.md` masih mengarahkan ke runner/stack Payload dan script
  `test:unit`, `test:integration`, `test:e2e`, `test:all` yang tidak tersedia
  pada manifest aktif. Angka tes v1 di dokumen itu bukan bukti untuk v2.
- Browser tests bergantung pada Playwright/axe di cache mesin melalui
  `UI_PLAYWRIGHT_MODULE` / `UI_AXE_MODULE`; keduanya tidak dipatok oleh manifest
  tooling yang bisa dipasang dari checkout baru. Tidak ada workflow CI tracked
  untuk menjalankan gate aktif.
- Runner rilis menetapkan port 55420–55429. Pada audit ini port 55420 gagal
  `EACCES`, karena Windows mencadangkan 55396–55495. Runner berhenti sebelum
  membuat stack. Audit memakai salinan tes dengan port 55720–55729; guard target
  loopback tetap dipertahankan. Ini bukan kelulusan command asli tanpa penyesuaian.

**Perbaikan:** sediakan satu kontrak pengujian v2 dengan versi tooling terpatok,
script yang benar, dan CI. Parameterkan port fixture beserta guard-nya, atau
pilih port bebas secara terkontrol. Jalankan checkout bersih tanpa cache pribadi.
Tandai panduan Payload sebagai arsip dengan tautan jelas menuju panduan aktif.

### A03 — Required / P2: lima advisory dependency tooling belum ditriase

**Lokasi:** `pnpm-lock.yaml:354`, `pnpm-lock.yaml:1452`,
`pnpm-lock.yaml:1596`.

`pnpm audit --json` melaporkan **1 high + 4 moderate** pada tooling ESLint:

| Paket terpasang | Advisory | Perbaikan yang tercantum pada advisory |
| --- | --- | --- |
| `js-yaml 4.3.2` | [GHSA-2xrw-5p2q-h55j](https://github.com/advisories/GHSA-2xrw-5p2q-h55j), high | `>=4.3.3` |
| `minimatch 11.0.13` | [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr), moderate | `>=11.0.25` |
| `minimatch 11.0.13`, `@isaacs/nonrecursive-glob-match 1.1.0` | [GHSA-69rp-mmxg-f33g](https://github.com/advisories/GHSA-69rp-mmxg-f33g), moderate, dua entri paket | masing-masing `>=11.0.23`, `>=1.1.11` |
| `minimatch 11.0.13` | [GHSA-x3pc-7mcg-p4r2](https://github.com/advisories/GHSA-x3pc-7mcg-p4r2), moderate | `>=11.0.14` |

Path dependensi mengarah ke `eslint` / `eslint-config-next`. Audit produksi
terpisah, `pnpm audit --prod --json`, memberi **nol advisory**. Temuan tooling
ini tidak dinyatakan sebagai kerentanan endpoint produksi. Tidak dilakukan
reproduksi eksploit atau perubahan dependency otomatis.

**Perbaikan:** pilih pembaruan tooling/transitif yang kompatibel, tinjau changelog
dan perubahan lockfile, lalu ulang lint, unit, typecheck, build dan kedua audit.
Jika ditunda, catat keterjangkauan, alasan, pemilik dan tanggal review.

### A04 — Required / P2: judul dokumen admin belum menjelaskan tujuan halaman

**Lokasi:** `src/app/layout.tsx:13`, `src/app/admin/login/page.tsx:5`,
`src/app/admin/(protected)/[[...section]]/page.tsx:34`.

Login dan halaman admin mewarisi judul beranda
`GIBEI UISI — Galeri Investasi BEI`. Heading badan berubah menurut menu, tetapi
metadata dokumen tidak. Audit DOM mengonfirmasi judul generik pada login dan
akses ditolak; source dan fixture empat menu memakai metadata yang sama.
Pengguna tab/history tidak mendapat nama tujuan seperti Login atau Riset Admin.

**Kriteria:** WCAG 2.2 **2.4.2 Page Titled**. Ini temuan manual pada metadata,
bukan pelanggaran yang ditemukan axe/Pa11y. Pengumuman pembaca layar belum diuji.

**Perbaikan:** tetapkan metadata login dan metadata per menu admin, termasuk
ringkasan. Uji `document.title` setelah navigasi langsung dan Next Link.
Uji manual Chrome + NVDA: judul harus menyebut menu/tujuan yang sedang dibuka.

### A05 — Required / P2: informasi kampus bertentangan di satu beranda

**Lokasi:** `src/components/home/AboutSection.tsx:32`,
`src/components/home/HeroSection.tsx:94`.

Bagian Tentang menyebut **Kampus A**, sementara badge Hero menyebut
**Kampus B**. Audit tidak menetapkan kampus yang benar; dua teks tersebut perlu
diselaraskan dengan informasi yang dikonfirmasi pemilik sebelum konten dirilis.

**Perbaikan:** konfirmasi lokasi resmi, simpan di satu sumber konten, dan
periksa semua pemakai. Verifikasi beranda desktop/mobile menampilkan lokasi sama.

## Penyederhanaan dan performa: rekomendasi, bukan blocker terukur

- `asset-upload.ts:131` dan `:271` mempertahankan pipeline multipart lama,
  sedangkan POST/PUT route aktif mengembalikan 410 melalui
  `rejectLegacyAssetUpload`. Pipeline lama masih dipakai banyak fixture/tes.
  Pisahkan tanggung jawab live delete/cleanup dari helper legacy; rencanakan
  migrasi coverage ke intent/finalize sebelum mempertimbangkan penghapusan.
  Tidak ada fungsi dihapus dalam audit ini.
- `tests/integration/release-local.mjs:86` tidak menyalin `postcss.config.mjs`.
  Next `findConfig` mencari konfigurasi ke direktori induk, sehingga ini **bukan
  bukti Tailwind rusak**: build di folder `.tools` masih dapat memakai config
  parent. Salin config build secara eksplisit supaya rehearsal mandiri dan
  tidak bergantung pada parent checkout. Build audit utama sudah menyalinnya.
- **Potential impact:** public readers memakai no-store dan query setiap request;
  admin memuat seluruh daftar konten/aset. Belum ada pagination eksplisit atau
  pengukuran dengan dataset besar. Tambahkan batas/halaman sesuai kebutuhan dan
  ukur sebelum mengubah caching; pertahankan isolasi sesi dan nonce CSP.
- **Potential impact:** gambar upload pada kartu/galeri memakai `unoptimized`,
  sementara batas file gambar 5 MiB. Benchmark fallback tidak mengukur gambar
  asli tersebut. Ukur byte dan latensi dataset representatif; pertimbangkan
  rendition yang tetap menjaga pemeriksaan publikasi/revocation. Jangan
  mengubah no-store aset privat menjadi cache publik untuk mengejar skor.
- Hero desktop menyisakan bidang putih besar berlabel gambar tanpa elemen gambar
  (`HeroSection.tsx:81`). Putuskan apakah perlu materi visual final atau komposisi
  lain. Ini observasi visual, bukan kegagalan jaringan gambar yang terbukti.

## Hasil verifikasi

| Pemeriksaan | Hasil audit ini |
| --- | --- |
| Unit, Node 24.22.1 | **181 pass, 0 fail/skip** |
| ESLint, Node 24 | **PASS**, nol warning |
| Build produksi + typegen + TypeScript | **PASS**, salinan source tanpa env hosted |
| Audit dependency produksi | **0 advisory** |
| Audit seluruh dependency | **1 high, 4 moderate**, tooling; lihat A03 |
| Pola secret pada source/dokumen aktif | **0 hit / 316 file**; hanya pola terpilih, bukan full secret detection atau audit history |
| Suite beranda | **14 viewport, 15 kelompok interaksi**, dua scan axe; error JS/request eksternal/HTTP buruk nol |
| Scan tambahan halaman/status | **15 scan axe**, lima halaman × 320/640/1440; nol violation/overflow |
| Fixture UI admin | Empat menu × 320/640/1440, nol axe violation; navigasi/ringkasan PASS; fixture tidak membuktikan Auth/CRUD |
| Pa11y 9.1.1 / HTML_CodeSniffer WCAG2AA | **0 issue** pada publik/login dan form terbuka empat menu admin |
| SQL, strict + legacy dan rehearsal rilis | **7 suite / 324 assertion PASS per mode**, juga 324 PASS pada stack rehearsal rilis |
| Integrasi Auth/CRUD/upload/recovery | **14 suite PASS**, public regression PASS, provider outage/restart PASS; salinan tes dengan port alternatif |
| Intent/quarantine/recovery terpisah | **PASS**, termasuk concurrency, retry, pemulihan proses baru dan streaming 20 MiB |
| CAPTCHA lokal, Auth nyata + dummy keys resmi | **PASS**, widget/CSP/nonce, login, expiry/error/timeout dan penolakan provider; bukan validasi key produksi |

Pemeriksaan beranda meliputi skip link, menu keyboard/Escape, fokus dan active
navigation, responsive/landscape, reduced motion dan emulasi reflow 200%.
Emulasi bukan pembuktian seluruh perilaku zoom browser atau pembaca layar.
NVDA/VoiceOver nyata, forced colors dan keyboard internal iframe CAPTCHA
produksi tetap **manual / belum diuji pada audit ini**.

### Scorecard performa

Sumber: **Lab Lighthouse 13.9.1**, produksi loopback dengan data fallback,
mobile simulation, RTT 150 ms, throughput 1638.4 Kbps, CPU slowdown 4×.
Tiga run serial sesudah build: **93 / 83 / 95**, median **93**.
Mesin dipakai bersama proses lain; variasi tidak diatribusikan pasti ke satu
fungsi aplikasi. Run eksplorasi awal bernilai 86 dan disimpan terpisah.

| Metrik | Median tiga run | Target skill | Status |
| --- | --- | --- | --- |
| Lighthouse Performance | **93** | >=90 | PASS untuk cakupan lab ini |
| LCP | **1,12 s** | <=2,5 s | Good, lab |
| CLS | **0,00038** | <=0,1 | Good, lab |
| TBT | **305,5 ms** | Sasaran diagnostik <=200 ms | Perlu profiling; bukan INP |
| INP | **not measured** | <=200 ms | Tidak ada data interaksi lapangan |
| CWV p75 / CrUX | **not measured** | LCP/INP/CLS Good | Tidak ada field data |

Raw Lighthouse, axe, Pa11y, build, respons HTTP dan hasil sumber daya tersedia
di `artifacts/project-audit-20261231/`. Angka ini tidak membuktikan performa
dataset asli, koneksi Supabase hosted, atau region Vercel.

### Bukti integrasi final

- `artifacts/audit-release-remapped-20261231.log`: seluruh 14 suite
  (`security-hardening`, `research-articles`, `divisions`, `editorial`,
  `divisions-browser`, `editorial-browser`, `phase3-regressions`, `admin-ui`,
  `admin-login-ui`, `status-pages`, `asset-path-race`, `asset-recovery`,
  `asset-cleanup-http`, `direct-upload-browser`) PASS, beserta regresi publik
  dan readiness 503 saat provider dihentikan → 200 setelah restart.
- `artifacts/project-audit-20261231/integration-copy.json` mencatat perubahan
  port pada **16 file tes di salinan**, dari 55420–55429 ke 55720–55729.
  Tidak mengubah source aplikasi, assertion akses atau origin, dan tidak
  melewati suite. Hasil runner asli yang gagal bind disimpan terpisah.
- `artifacts/audit-grants-20261231.log`: fresh migrations dan 324 assertion SQL
  pada mode strict, kemudian 324 pada mode legacy; masing-masing stack baru
  dihentikan dan volume disposable milik run dibersihkan. Ini pengulangan
  kontrak yang sama pada konfigurasi berbeda, bukan 648 assertion unik.
- `artifacts/audit-quarantine-20261231.log`: kontrol akses upload, immutability,
  expiry, finalisasi atomik/concurrency, lost acknowledgement, recovery proses
  baru, partial cleanup, streaming PDF 20 MiB dan pencabutan akses setelah
  unpublish PASS. Identitas dummy, objek dan stack proof dibersihkan.
- Bukti internal hasil rilis:
  `.tools/audit-integration-tebE9b/.tools/release-local-7ZMNPH/result.json`,
  berstatus `passed`. Log bertanda `private` dan file akun fixture tidak untuk
  dipublikasikan; laporan ini hanya merangkum hasil tanpa credential.
- `artifacts/audit-captcha-20261231.log`: Auth lokal menolak token hilang,
  menerima dummy resmi pada verifier always-pass, dan menolak token pada
  verifier always-fail. Widget nyata/nonce/CSP, 320/640/1440 + axe, reset dan
  login HttpOnly PASS. Simulasi callback expiry/error/timeout dan keyboard
  boundary diuji terpisah; tidak diklaim membuktikan internal iframe Cloudflare
  atau key/hostname produksi. Stack CAPTCHA disposable juga dihentikan.

## Kontrol yang terbukti baik dan batasnya

- Otorisasi memverifikasi Auth user dan membership admin aktif pada server;
  RLS/grants menjadi lapisan independen. DTO publik dibatasi, draft dipisahkan,
  dan kegagalan sumber tidak disamakan dengan daftar kosong.
- Cookie server-only HttpOnly/Secure produksi, CSP nonce serta header anti-frame
  tersedia. Scan lokal memastikan header hadir pada halaman/status; HTTPS
  hosted tetap membutuhkan bukti sendiri.
- Input memiliki allowlist, batas byte, MIME/signature, path storage generated,
  optimistic concurrency dan lifecycle/journal upload persisten.
- Readiness tanpa konfigurasi mengembalikan **503** meskipun home fallback 200;
  output tidak mengungkap detail provider.
- Tidak ditemukan blocker keamanan aplikasi yang terkonfirmasi pada cakupan
  review dan tes yang selesai. Ini bukan jaminan bebas celah atau sertifikasi
  kepatuhan WCAG. Bukti security fixture tidak diperlakukan sebagai pentest.

## Gate yang harus tetap tertutup sebelum Ship / Deploy

1. Tindak lanjuti A01–A05 dan ulang tes yang relevan; gunakan snapshot source
   immutable yang memuat perubahan lokal yang memang ingin dirilis.
2. Lengkapi uji manual aksesibilitas, serta ukur dataset konten/aset asli.
3. Sesudah izin tahap hosted tersendiri: verifikasi navigasi/CRUD admin,
   CAPTCHA nyata, cookie/Origin/CSP pada HTTPS, upload maksimum 5/20 MiB,
   SMTP/recovery, dan kompatibilitas Storage di target yang benar.
4. Tetapkan owner monitoring/alert, backup off-site/retention dan rollback.
   Bukti historis pada `deployment-readiness.md` tidak dianggap bukti kondisi
   hosted saat ini. Audit ini tidak menghubungi atau mengubah target hosted.

Ship / Deploy tidak dijalankan. Artefak audit lokal dan laporan ini merupakan
hasil yang dapat direview sebelum pekerjaan perbaikan berikutnya.

Cleanup audit: seluruh stack disposable selesai teardown; pemeriksaan akhir Docker menunjukkan nol container berjalan. Docker Desktop yang dinyalakan untuk audit kemudian dihentikan kembali tanpa force. Server build/metrics/fixture yang dibuat audit dihentikan oleh masing-masing runner. Tidak ada commit, push, migrasi hosted, atau deployment.
