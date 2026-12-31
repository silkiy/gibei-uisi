# Cleanup source setelah triase GitGuardian

## Pengiriman dua commit triase

Dua commit berikut telah di-push ke `origin/main` pada
`https://github.com/silkiy/gibei-uisi.git`:

- `6079571`: bukti triase lima alert PostgreSQL.
- `878e5dd`: hasil verifikasi status false positive di GitGuardian.

`git ls-remote --heads origin main` mengembalikan
`878e5dd809f495e48a24a53f8e4839711cb58a55`, sama dengan commit lokal tujuan.
`6079571` juga diverifikasi sebagai ancestor commit tersebut. Tidak ada force
push, perubahan riwayat, atau langkah Ship/Deploy.

## Dasar penentuan kode yang tidak dipakai

Penelusuran menggunakan dependency graph TypeScript, pencarian referensi
seluruh source/pengujian/skrip, dan inspeksi konvensi route dari dokumentasi
Next.js yang terpasang. File `page`, `layout`, `route`, `error`, `not-found`,
serta `proxy.ts` diperlakukan sebagai entrypoint framework, meskipun tidak
diimpor langsung oleh file lain. Kandidat dari analisis otomatis ditinjau
terlebih dahulu sebelum dihapus.

## Perubahan

| Area | Cleanup | Dasar |
| --- | --- | --- |
| `src/lib/supabase/client.ts` | Hapus helper `createSupabaseClient` | Tidak ada importer atau pemanggil pada aplikasi, pengujian, maupun skrip. Client Supabase yang benar-benar dipakai tetap berada di modul server/pembaca publik. |
| `env.example` | Hapus pointer template lama | Tidak berisi konfigurasi; README dan setup memakai `.env.example` sebagai template utama. |
| `public/.gitkeep` | Hapus placeholder folder | `public/` sudah berisi aset dan font yang dilacak Git. |
| `contracts.ts` | Hapus `STATIC_SECTION_KEYS` | Tidak ada pembaca; validasi field yang aktif tetap dipertahankan. |
| `validation.ts` | Hapus `isNonEmptyString` | Tidak ada pemanggil; validator lain tidak berubah. |
| Sepuluh modul admin | Jadikan 12 export sebagai simbol internal | Pemakaian hanya terjadi di file masing-masing; implementasi dan tipe hasil tetap sama. |
| `globals.css` | Hapus 38 selector lama dari 13 keluarga class | Hero saat ini memakai utility class, dokumentasi memakai figure/grid, dan header tidak lagi merender tautan portal lama. |
| `tests/browser/active-navigation.mjs` | Klik pointer pada toggle sticky yang sudah terlihat | Menghindari auto-scroll locator yang terbukti menggeser halaman pada build lama maupun baru; assertion target klik, menu terbuka, navigasi aktif, dan kestabilan scroll tetap dijalankan. |

Simbol yang dijadikan internal: `DivisionInput`, `parseArticleBody`,
`SIGNED_URL_EXPIRES_IN`, `AssetReferences`, `ValidatedAssetContent`,
`ValidatedAssetMetadata`, `AssetUploadProps`, `editorialControl`,
`AssetCleanupResult`, `IntentRouteDependencies`, `PublicContent`, dan
`ArticleResult`.

Keluarga class yang dihapus: `portal-link`, `hero`, `hero-content`,
`hero-eyebrow`, `status-dot`, `hero-description`, `hero-actions`, `statistics`,
`events-grid`, `event-card`, `tag-green`, `event-details`, dan `event-footer`.
Pada selector berkelompok, hanya anggota yang sudah tidak dipakai yang
dihapus. Perbandingan AST PostCSS membuktikan deklarasi seluruh selector
yang tersisa sama dengan sebelum cleanup. Ukuran source CSS setelah normalisasi
LF turun dari **19.839 menjadi 16.219 byte**; angka ini bukan ukuran transfer
stylesheet hasil build.

## Yang tetap diperlukan

- `legacy-asset-upload.ts` dan `asset-request.ts` dipakai pengujian regresi
  upload, race, dan pemulihan. Tidak adanya route produksi yang mengimpornya
  bukan alasan untuk menghapus fixture tersebut.
- Aset dokumentasi, varian gambar yang tercatat di panduan aset, font, serta
  lisensinya tetap dipertahankan.
- Migrasi SQL, laporan audit, arsip desain v1 yang sebelumnya diminta pengguna,
  riwayat task, dan bukti pengujian yang dilacak bukan sampah runtime.
- `.env.local` dan file operator privat tidak dibuka atau diubah.

## Triase hook desain

Dua temuan `design-system-font` untuk `Inter Fallback` dan `Jakarta Fallback`
adalah false positive. Keduanya sudah ada pada commit `878e5dd`, mengacu ke
Arial lokal dengan penyesuaian metrik untuk font swap, dan tujuannya dijelaskan
di `performance-optimization-2026-12-31.md`. Tidak ada pemilihan typeface baru.
Pengecualian melalui CLI Impeccable dibatasi pada **nilai dan file
`src/app/globals.css`**; tidak ada ignore-file atau ignore-rule. Tidak ada
temuan hook yang sengaja dibiarkan tanpa triase pada perubahan ini.

## Verifikasi

- Baseline lint dan typecheck ketat: **lulus**.
- Sesudah cleanup: lint dan TypeScript dengan `--noUnusedLocals
  --noUnusedParameters --incremental false`: **lulus**.
- Seluruh unit test: **186/186 lulus**, tanpa mengubah unit test.
- Perbandingan AST CSS: **lulus**, deklarasi selector aktif tidak berubah.
- Analisis dependency/export sesudah cleanup: **tidak ada export tanpa pemakai**;
  dua file di luar graph route produksi tetap dipakai fixture upload.
- Build produksi terisolasi dan typecheck build: **lulus**.
- Browser publik: **14 pemeriksaan layout dan 15 interaksi lulus**, dua audit
  axe tanpa violation, tanpa console error/request eksternal/respons gagal;
  kedua font dimuat sesuai pemeriksaan preload/cache.
- Pa11y beranda dan login: **0/0 temuan**.
- Lighthouse pada Chromium default repo: **93 / 94 / 89**, median **93**,
  memenuhi budget repo **median minimal 90**. Median LCP **905 ms**, CLS **0**,
  TBT **318,5 ms**. Salah satu run berada di bawah 90; hasil tidak diklaim
  sebagai jaminan bahwa setiap run selalu mencapai 90.
- Runner lengkap `tests/browser/performance-local.mjs`: **exit 0**, seluruh
  tahap build/typecheck/public-ui/metrics lulus pada run final.
- `git diff --check`: **lulus**.

Bukti lokal tersimpan di `artifacts/cleanup-unit.log`,
`artifacts/cleanup-lint.log`, `artifacts/cleanup-typecheck.log`,
`artifacts/cleanup-css-verification.json`,
`artifacts/local-performance/run-0iYUvn/result.json`, dan
`artifacts/local-metrics/run-qi85qA/result.json`. Artefak tersebut diabaikan Git;
hasil ringkasnya dicatat di dokumen ini.

Runner performa pertama ditolak sandbox ketika membuat junction `node_modules`;
runner yang sama dijalankan ulang dengan izin filesystem yang diperlukan.
Run berikutnya lulus build/typecheck tetapi gagal pada pemeriksaan menu mobile.
Diagnosis pada build cleanup dan build lama yang pernah lulus menemukan hasil
identik: klik locator menggeser scroll dari 2.168 ke 1.762 px sebelum toggle
dibuka, sehingga penanda section berubah. Klik pointer pada koordinat tombol
yang sama mempertahankan scroll 2.168 px dan section `divisi`, termasuk saat
menu ditutup kembali. Pengujian diperbaiki dengan bounding box, hit test tombol,
klik pointer nyata, dan assertion scroll tidak berubah. Timeout dan assertion
navigasi tidak dilonggarkan; kode navigasi aplikasi tidak diubah.
Runner menggunakan data fallback publik tanpa `.env` atau provider hosted.
Tidak ada migrasi/schema, query, atau perilaku autentikasi yang diubah sehingga
pengujian SQL/hosted tidak diperlukan untuk cleanup ini.

Commit cleanup dibuat di branch lokal `chore/unused-source-cleanup-2026-12-31`
dengan satu file per commit. Permintaan push pada
giliran ini mencakup dua commit triase di atas; commit cleanup berikutnya belum
di-push. Ship/Deploy tetap **HOLD**.
