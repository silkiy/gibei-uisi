# GIBEI UISI — Rebuild v2

Situs GIBEI UISI berbasis Next.js: beranda publik yang responsif, admin dashboard
Supabase untuk mengelola konten, layout yang dapat dioperasikan lewat keyboard,
serta font dan logo lokal. Implementasi aktif berada di `main`.

## Branch proyek

| Branch | Isi dan kegunaan |
| --- | --- |
| `main` | Beranda publik, CRUD empat menu admin, aset privat, dan detail artikel publikasi sudah digabung; audit Fase 4 terpisah. |
| `demo/website-v1` | Snapshot seluruh kode demo v1 pada commit `ec4f8de`. |
| `rebuild/website-v2` | Histori rebuild v2 sebelum penggabungan ke `main`. |

Branch lama lain (`feature/...`, `fix/...`) adalah histori pekerjaan yang sudah
digabung atau diarsipkan. Branch demo mempertahankan source v1; deployment demo
merupakan konfigurasi terpisah.

Untuk menjalankan demo v1 bersamaan dengan rebuild, gunakan checkout/worktree
terpisah beserta dependency dan environment v1. Environment v1 telah disimpan
dalam snapshot lokal yang disebut di bagian pemulihan; jangan salin ke Git.

## Menjalankan proyek

Gunakan Node.js `24.22.1` (lihat `.node-version`) dan pnpm `10.24.0`.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm dev
```

Buka http://127.0.0.1:3000. Beranda publik dapat dibuka tanpa akun; halaman
`/admin` memerlukan environment Supabase dan satu akun admin. Statistik,
publikasi dan mitra ilustrasi diberi label contoh. Publikasi published membuka
halaman artikel internal; contoh fallback ketika sumber data terputus tetap
memakai tombol nonaktif.

Script development dan build memakai Webpack karena worker PostCSS Turbopack
gagal dijalankan pada mesin Windows ini. Framework tetap Next.js App Router.
Cache pnpm lokal disimpan di `.pnpm-store/` melalui `.npmrc` dan diabaikan Git.

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm start
```

## Struktur aplikasi

- `src/app/layout.tsx`: root layout dan metadata.
- `src/app/page.tsx`: susunan bagian Beranda sebagai Server Components.
- `src/app/admin/`: login, layout terlindungi, dan shell admin.
- `src/app/publikasi/[id]/`: detail artikel published dan pemulihan sumber terputus.
- `src/app/api/`: route serving aset publik dan upload/replace/delete admin.
- `src/components/home/`: satu file per section; `page.tsx` hanya menyusun urutannya.
- `src/components/site/`: branding, ikon SVG, header/menu, footer, dan `Section` bersama.
- `src/components/admin/`: shell admin dan kontrol upload aset.
- `src/content/site-contact.ts`: satu sumber daftar media sosial untuk Kontak dan footer.
- `src/lib/admin/` dan `src/lib/supabase/`: kontrak, validasi, seed, auth, akses data, dan client Supabase.
- `supabase/migrations/`: skema admin dashboard, RLS, dan seed contoh.
- `src/app/globals.css`: token visual dan layout mobile-first 320 px–ultrawide.
- `public/fonts/`: Inter dan Plus Jakarta Sans lokal beserta lisensi OFL; URL font memakai fingerprint konten.
- `public/images/`: logo hasil ekspor Stitch.
- `tests/unit/` dan `tests/browser/`: unit test Node serta regresi responsif, menu, keyboard, dan axe.
- `docs/` dan `tasks/`: PRD, rencana rebuild, laporan Sprint 2, dan histori v1.

Stack aktif: Next.js App Router, React, TypeScript, Tailwind CSS, ESLint,
Supabase (PostgreSQL, Auth, Storage), dan `@supabase/ssr`. Payload, dashboard
lama, route API lama, library database lama, dan skrip seed/migrasi lama telah
dikeluarkan dari aplikasi aktif.

## Menghubungkan Supabase

Gunakan environment yang terpisah untuk development dan jangan mengarahkan aplikasi
ke data produksi lama.

1. Buat proyek baru di [Supabase](https://supabase.com/dashboard) atau gunakan
   proyek development yang terisolasi.
2. Salin Project URL dan publishable key (atau anon key) dari **Project Settings >
   API**.
3. Buat `.env.local` dari `.env.example`:

   ```sh
   cp .env.example .env.local
   ```

4. Isi `NEXT_PUBLIC_SUPABASE_URL` dan
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` pada `.env.local`.
5. Buat widget Turnstile dengan hostname development yang dipakai browser
   (misalnya `localhost`). Isi public site key pada
   `NEXT_PUBLIC_TURNSTILE_SITE_KEY`. Secret widget hanya dipasang di pengaturan
   **Supabase Auth > CAPTCHA**, lalu aktifkan provider Turnstile di proyek
   development yang sama. Widget saja tidak melindungi endpoint Auth langsung.
6. Aktifkan satu akun admin sesuai [panduan admin](docs/admin-dashboard.md).
   Restart `pnpm dev` setelah mengubah environment. Buka `/admin/login`, selesaikan
   widget, dan pastikan login menuju Ringkasan. Tanpa konfigurasi CAPTCHA,
   form sengaja dinonaktifkan dengan pesan konfigurasi belum tersedia.
7. Jangan menyimpan `service_role`, secret Turnstile atau secret database pada
   variabel `NEXT_PUBLIC_*`. Untuk preflight hosted, isi `APP_ORIGIN` dengan
   origin HTTPS yang tepat; [runbook](docs/deployment-runbook.md) menjelaskan
   pemisahan environment dan hostname Preview/Production.

Tes otomatis membuat proyek Auth lokal disposable dengan dummy key resmi.
`ADMIN_LOCAL_CAPTCHA_BYPASS` hanya dipasang oleh runner fixture yang menjamin
target loopback; jangan menambahkannya ke `.env.local` development atau hosted.
Jalankan [kontrak pengujian v2](docs/testing.md) untuk membuktikan jalur login
tanpa memakai akun atau mengubah konfigurasi hosted.

Client browser tersedia di `src/lib/supabase/client.ts`; client server berbasis
cookie ada di `src/lib/supabase/server.ts`. Migration hanya dijalankan pada target
development terisolasi setelah persetujuan; jangan apply ke database
remote/production. Skema dan panduan admin ada di
[spec admin dashboard](tasks/spec-admin-dashboard.md).

## Acuan pekerjaan

- [PRD v1.1](docs/PRD-v1.1.md)
- [Keputusan rebuild](docs/rebuild-v2.md)
- [Kanban rebuild](https://github.com/users/silkiy/projects/5/views/6)
- [Rincian task RB](tasks/github-project-5/rebuild-v2/README.md)
- [Laporan Sprint 2](docs/sprint2-clean-code.md) dan [ringkasannya](docs/sprint2-ringkasan.md)
- [Spec admin dashboard](tasks/spec-admin-dashboard.md)

Dokumentasi dan hasil tes v1 merupakan histori, bukan bukti kelulusan v2.
Admin dashboard satu admin sudah menyediakan CRUD Divisi, Pengurus, Riset dan
Dokumentasi, termasuk upload/serving aset serta artikel publikasi. Divisi Strategy
melakukan publikasi melalui menu Riset; tidak ada akun/role Strategy baru.
Urutan disimpan per konten dengan pemeriksaan versi, bukan bulk reorder.
Lihat [panduan admin](docs/admin-dashboard.md),
[panduan artikel](docs/publication-articles.md) dan
[audit Fase 4](docs/phase4-admin-audit.md) dan
[hardening Fase 4](docs/phase4-hardening.md). Header/CSP nonce, sesi admin HttpOnly
server-only, serta hook cooldown password sudah ditambahkan. Hook perlu migrasi
dan aktivasi Auth terpisah; merge kode tidak mengubah hosted Supabase.
TLS/CDN, SMTP dan pengaturan hosted tetap perlu verifikasi saat deployment.
Tidak ada role Admin/Media multi-role.

Beranda sudah menyertakan section Kontak (`#kontak`) dengan empat nama kanal
media sosial yang diberikan pemilik dan keterangan "Tautan resmi akan
dikonfirmasi." URL eksternal belum diaktifkan. Rincian delapan file section ada
di [kontrak UI](docs/technical/beranda-ui.md#kepemilikan-file-section).

Section utama mempunyai tinggi minimal satu viewport di bawah header; konten
yang panjang tetap memanjang alami. Klik menu menempatkan section tujuan tepat
di bawah header sehingga potongan section tetangga tidak ikut terlihat setelah
perpindahan selesai. Mitra dan footer tetap mengikuti panjang isinya.

## Verifikasi UI

Kontrak UI: [Beranda v2](docs/technical/beranda-ui.md).
Hasil runtime dan batas verifikasi: [laporan Beranda](docs/reports/beranda-ui.md).

Tooling browser dipatok di devDependencies dan lockfile. Setelah install, jalankan
`pnpm exec playwright install chromium`, lalu `pnpm test:ui` dengan server lokal
aktif. Default memakai Chromium milik Playwright; `UI_BROWSER_CHANNEL=chrome`
opsional untuk Chrome yang sudah terpasang. `UI_BASE_URL` default
`http://127.0.0.1:3000`. Bukti ditulis ke `artifacts/beranda-ui/` yang diabaikan
Git. Perintah unit, integrasi, CAPTCHA, accessibility dan CI ada pada
[kontrak pengujian v2](docs/testing.md); hasil v1 disimpan sebagai arsip.

## Pemulihan implementasi lama

Source v1 tersimpan dalam Git pada commit
`ec4f8dee1fc6c5754b02b2c56fae5fde502d1494` (baseline `main` saat setup).
Snapshot lokal sebelum reset juga disimpan di
`artifacts/rebuild-baseline-20261116/`, termasuk konfigurasi privat dan perubahan
`next-env.d.ts` sebelumnya. Folder ini diabaikan Git dan tidak boleh dipublikasikan.
Environment lama dipindahkan ke snapshot agar tidak dimuat oleh starter baru.

Database, media, dan backup lama tidak dihapus. Jangan menghubungkan rebuild ke
database/media produksi sebelum isolasi target baru diputuskan di RB-001/RB-006.
Belum ada deployment produksi.
