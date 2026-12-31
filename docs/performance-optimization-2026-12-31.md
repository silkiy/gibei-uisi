# Optimasi performa Chromium — 31 Desember 2026

**Target Chromium default repo LULUS: 91 / 92 / 92, median 92.**
**Ship / Deploy tetap HOLD.** Target pengujian adalah median Lighthouse mobile
minimal **90**. Browser, versi tooling, CPU slowdown
4× dan threshold tidak diubah. Build/perbandingan memakai data contoh publik
tanpa konfigurasi provider pada waktu build maupun start.

## Bukti sebelum perubahan

`artifacts/local-metrics/run-Kq6wOz/result.json` mencatat Chromium
**156.0.8078.4**, Lighthouse **13.9.1**, skor **88 / 89 / 91**, median **89**,
TBT median **425,5 ms**, LCP **1,11 s**, CLS **0**. Default repo berasal dari
Playwright **1.64.1**, tanpa channel atau executable override.

Profil CDP pada build yang sama memperlihatkan Layout sekitar **1235 ms** dengan
CPU throttle nyata 4×. Ini trace diagnostik, berbeda dari CPU simulation
Lighthouse; angkanya tidak boleh dibandingkan langsung dengan TBT Lighthouse.
Eksperimen respons stylesheet lokal memberi hasil:

| Eksperimen | Layout | Evaluasi script |
| --- | --- | --- |
| Baseline | 1234,7 ms | 364,0 ms |
| Pembungkusan judul biasa | 1249,9 ms | 375,3 ms |
| Menunda section offscreen | 895,4 ms | 375,0 ms |

Eksperimen offscreen mengurangi biaya Layout sekitar **27%** pada trace tersebut.
Pembungkusan judul tidak memberi keuntungan terukur dan tidak diubah. Trace dan
ringkasan eksperimen tersimpan di `artifacts/performance-profile-*.json` serta
`artifacts/performance-profile-experiments.log`.

Kandidat offscreen tersebut **tidak dipakai**: rehearsal pertama menangkap
regresi menu aktif sesudah Back/reload. Eksperimen CSS lanjutan juga belum
menunjukkan stabilitas yang memadai. Source final mempertahankan render section
semula dan tidak menambahkan logic penundaan konten atau pemulihan scroll.

## Hambatan font dan perubahan yang diterapkan

Pada build Windows yang diuji, `next-font-manifest.json` mempunyai `app: {}`
meskipun dua font `.p.woff2` sudah dihasilkan. Log modul Webpack menunjukkan
path loader memakai backslash, sedangkan pencarian manifest pada source Next
terpasang memeriksa `/next-font-loader/index.js?`. Network Lighthouse menunjukkan
font baru dimulai sesudah CSS, sehingga dokumen mengalami beberapa Layout mahal.
Ini temuan pada build/versi yang diuji, bukan klaim semua build Next bermasalah.

Eksperimen preload pada snapshot menambahkan dua resource hint font yang sama,
tanpa mengubah CSS/font bytes. Trace memperlihatkan Layout **843,5 ms**, dibanding
baseline **1234,7 ms**. Beban CPU evaluasi script juga bervariasi antarrun; trace
ini dipakai untuk memilih kandidat, bukan sebagai bukti budget akhir. Manifest
snapshot eksperimen dicadangkan lalu dipulihkan; dependency Next tidak diedit.

Source final memuat dua font lokal sebagai aset publik dengan URL fingerprint
SHA-256. `RootLayout` mengirim dua preload font, sementara `@font-face` mengacu
ke URL yang sama. Byte font, variable weights, `font-display: swap` dan metrik
fallback Arial dipertahankan. Font beserta lisensi OFL berada di `public/fonts/`.
Cache satu tahun/immutable hanya diterapkan pada dua URL fingerprint tersebut;
font statis tidak melewati refresh Auth di Proxy. Tidak ada dependency baru.

Saat mengganti font, buat fingerprint filename baru dan perbarui registry
`src/content/site-fonts.mjs` serta URL `@font-face` bersama-sama. Pertahankan
lisensi dan hitung ulang metrik fallback bila file/typeface berubah. Tes delivery
memverifikasi fingerprint, byte dan satu download untuk mencegah URL immutable
dipakai ulang bagi konten baru.

`tests/browser/font-loading.mjs` menguji preload hadir, setiap font diunduh satu
kali, fingerprint cocok dengan byte, MIME/cache benar, conditional request 304,
dan HTML dinamis tidak mendapat cache publik/immutable. Regresi hash, Back,
reload, keyboard dan responsive dijalankan tanpa melonggarkan assertion.

`pnpm test:performance` membangun snapshot baru tanpa provider, menjalankan
TypeScript, seluruh regresi beranda, lalu Pa11y dan tiga Lighthouse secara serial
dengan Chromium repo. Perintah gagal jika suatu tahap gagal atau median di bawah
90. Runner tidak membaca `.env.local` dan membersihkan server miliknya.

## Verifikasi setelah perubahan

`pnpm test:performance` selesai dengan exit **0**. Bukti tahapan:
`artifacts/local-performance/run-UG5BNN/result.json`; snapshot source final
`.tools/performance-build-DLABRl`. Raw Lighthouse/Pa11y:
`artifacts/local-metrics/run-9pbQv7/`. Semua run serial, setelah build dan
regresi UI selesai, tanpa suite browser/build lain yang berjalan bersamaan.

| Metrik | Sebelum | Sesudah |
| --- | --- | --- |
| Skor tiga run | 88 / 89 / 91 | **91 / 92 / 92** |
| Median Performance | 89, FAIL | **92, PASS** |
| Median LCP | 1,11 s | **1,11 s** |
| Median CLS | 0 | **0** |
| Median TBT | 425,5 ms | **360 ms** |
| Median Speed Index | 1,56 s | **1,11 s** |
| Median Style & Layout | 799,7 ms | **310,4 ms** |
| Median awal request font pada trace Network | 256,8 ms | **53,9 ms** |
| Median transfer JavaScript awal | 150665 byte | **150662 byte** |
| Median benchmark index CPU | 1415 | 1316,5 |

Budget median tidak diturunkan; ketiga skor akhir juga masing-masing >=90.
Biaya Style & Layout berkurang sekitar **61%**. Benchmark index CPU akhir lebih
rendah, sehingga hasil ini tidak dijelaskan sebagai keuntungan CPU yang lebih
cepat. Mesin tetap dipakai bersama proses lain; skor lab bukan jaminan skor
identik pada setiap pengulangan. Ringkasan per run dan konfigurasi throttling
tersimpan di `artifacts/performance-final-comparison.json`.

| Pengujian relevan | Hasil |
| --- | --- |
| Unit setelah perubahan font/Proxy | **186 PASS**, tanpa fail/skip |
| ESLint | **PASS**, tanpa warning |
| Fresh production build + TypeScript | **PASS** |
| Beranda responsive, keyboard, hash/Back/reload, reflow, Hero, axe | **PASS** |
| Font preload/download tunggal/fingerprint/MIME/cache/304 | **PASS** |
| Kontrol negatif pada build lama | **PASS**: tes baru menangkap preload yang hilang |
| Pa11y HTMLCS beranda/login fallback | **0 temuan** |
| Layout/axe empat menu admin, fixture tanpa Auth/CRUD | **PASS**, 320/640/1440 px; 12 pemeriksaan axe dengan 0 violation |
| `git diff --check` | **PASS** |

Kedua font dan kedua lisensi OFL identik blob Git-nya dengan file sebelum
pemindahan. Snapshot/image Hero sesudah perubahan juga diperiksa secara visual.
Pengujian beranda tidak menerima external request, bad response atau page error.
Kandidat render section yang gagal dan log eksperimen dipertahankan sebagai bukti;
hasil final memakai source tanpa kandidat tersebut.

Uji admin memakai komponen asli dengan props dummy pada fixture terisolasi;
buktinya `.tools/admin-layout-t1rZny/result.json` dan
`artifacts/performance-optimization-admin-layout.log`. Fixture ini tidak
dimaknai sebagai pengujian ulang Auth/CRUD. SQL, upload/quarantine dan CAPTCHA
provider tidak diulang karena implementasinya tidak berubah pada optimasi ini;
hasil run terdahulu tetap dirinci dalam laporan perbaikan audit.

Semua server lokal milik run sudah dihentikan oleh runner. Tidak ada perubahan
hosted, commit, push atau deployment. Snapshot dan raw hasil pengukuran lokal
dipertahankan untuk review.

TBT masih di atas sasaran diagnostik 200 ms; TBT bukan INP. Run ini memakai data
contoh tanpa provider, bukan dataset/provider hosted sehat atau data CWV p75.
Tidak ada klaim INP lapangan, pembaca layar manual atau sertifikasi WCAG. Gate
hosted/manual yang tercantum pada audit utama tetap berlaku.

## Triase hook font

Tiga peringatan `overused-font` pada deklarasi Inter, fallback Inter dan Plus
Jakarta Sans diperlakukan sebagai pengecualian desain yang dipertahankan.
`HEAD 36c8ada:src/app/layout.tsx` sudah memakai kedua font tersebut; optimasi
ini mengubah pemuatannya, bukan memilih typeface baru. Dua pengecualian nilai
`inter` dan `plus jakarta sans` dicatat melalui CLI Impeccable di
`.impeccable/config.json`, masing-masing hanya untuk `src/app/globals.css`,
dengan alasan keputusan agent dan bukti HEAD. Tidak ada klaim user confirmed.
Tidak ada ignore-file atau ignore-rule. Scan ulang CSS tidak melaporkan tiga
peringatan itu; scan regex CSS bukan pengganti uji runtime/aksesibilitas di atas.
