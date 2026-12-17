# Spec: Halaman detail publikasi

**Status:** disetujui pengguna; implementasi lokal selesai, final verification dan
human acceptance dicatat pada checklist/evidence. Bukan deployment remote.
**Baseline:** main `a1d07c8`, Fase 1–3 dan revisi UI admin sudah merged.
**Urutan:** perluasan ini diselesaikan dan direview sebelum P4-01.
**Dokumen terkait:** `tasks/spec-admin-dashboard.md`,
`tasks/plan-publication-articles.md`, `tasks/todo-publication-articles.md`.

## Tujuan dan keputusan pengguna

Pengunjung memilih **Baca selengkapnya** pada kartu publikasi, lalu membuka
halaman detail pada website dan tab yang sama. Satu admin mengelola kontennya
melalui menu **Riset**, bukan menu Blog baru. Draft/published, keamanan aset dan
disclaimer akademis tetap berlaku.

Sukses: admin membuat/mengedit artikel tanpa edit kode; hanya publikasi published
dapat dibaca; lampiran lama tidak rusak; desain beranda selain perilaku kartu
publikasi tidak berubah.

## Keputusan yang disetujui

1. URL versi awal `/publikasi/[id]` menggunakan ID stabil yang sudah ada.
   Mengganti judul tidak mengganti URL. Slug judul/redirect historis ditunda.
2. Isi artikel versi awal berupa **teks paragraf**, bukan rich-text/Markdown/HTML.
   Baris kosong memisahkan paragraf. Tidak ada editor atau dependency baru.
3. Isi lengkap bersifat opsional agar publikasi lama dan materi berbasis file
   tetap valid. Halaman tanpa isi lengkap memperlihatkan ringkasan dan pesan
   "Isi artikel lengkap belum ditambahkan.", bukan artikel hasil karangan.
4. File atau tautan sumber tetap saling eksklusif sesuai aturan yang sudah ada.
   Artikel dapat berdiri sendiri atau mempunyai salah satu sumber tersebut.
5. Semua record research published yang berhasil dibaca dari DB memiliki detail,
   termasuk data contoh yang tetap berlabel contoh. Contoh statis saat sumber
   beranda unavailable **tidak** mendapat tautan detail yang seolah-olah valid.

## Perilaku publik

### Beranda

- Pertahankan judul "Riset Terkini Mahasiswa", kategori/tanggal, ringkasan,
  penulis, sampul opsional, grid dan disclaimer yang ada.
- CTA record published dari DB menjadi **Baca selengkapnya** menuju URL internal.
  CTA ini tidak memakai label unduhan/sumber.
- Catatan ketersediaan disesuaikan seperlunya agar tidak mengatakan artikel
  internal belum dapat dibuka ketika detail sebenarnya tersedia.
- Tidak memuat isi lengkap dalam query daftar/kartu atau DOM beranda.
- Empty yang sukses tetap empty; unavailable tetap contoh statis dengan CTA
  nonaktif. Tidak mencampur fallback dengan hasil published.

### Detail

- Tampilkan satu judul, kategori, tanggal sumber, penulis, ringkasan dan isi
  lengkap bila tersedia. Sampul opsional memakai alt dari aset yang sah.
- File PDF/slide/document dan HTTPS sumber muncul sebagai aksi terpisah bila
  tersedia. Pertahankan nilai label yang sudah disimpan sebagai label aksi
  lampiran/sumber; jangan mengubah bytes, path atau ID aset.
- Pertahankan disclaimer edukasi yang sama dengan beranda. Sediakan tautan nyata
  **Kembali ke publikasi** menuju `/#publikasi`.
- Gunakan identitas/tipografi publik yang ada, lebar baca nyaman, heading dan
  paragraf semantik, wrapping teks panjang, fokus keyboard serta layout mobile.
  Tidak merombak header/footer/section lain; tautan anchor harus menuju beranda,
  bukan anchor yang tidak ada di halaman detail.
- ID tidak valid, tidak ditemukan, draft, dihapus atau unpublish: `notFound()`,
  tanpa membocorkan judul, body, lampiran atau keberadaan record draft.
- Kegagalan DB tidak diubah menjadi artikel fallback atau 404 palsu: error aman
  dan terkontrol dengan opsi mencoba kembali; detail teknis hanya server-side,
  tanpa kredensial/data privat. Penanganan unavailable harus diuji terpisah.
- Metadata judul/deskripsi hanya dari record published yang berhasil dibaca.
  Jangan memakai title/body draft pada metadata atau RSC. Tidak menambah SEO kit.

## Data, validasi dan kompatibilitas

- Tambah kolom nullable `research.article_body`, maksimal 50.000 karakter.
  `NULL` berarti belum ada isi lengkap. Whitespace-only dinormalisasi `NULL`
  oleh aplikasi; DB melarang teks non-null yang kosong setelah trim.
- Migrasi baru bersifat additive dan memiliki prosedur rollback yang jelas;
  tidak mengedit migrasi historis, menghapus data atau menulis isi artikel palsu.
  Rollback kolom dapat menghilangkan body baru: backup dan persetujuan diperlukan.
- Server memeriksa tipe, panjang, kontrol karakter dan field allowlist.
  Body dirender sebagai teks React yang di-escape, bukan HTML mentah/eval.
  HTML/skrip yang diketik tidak boleh berjalan; tidak ada parser Markdown/HTML.
- Pertahankan auth server, RLS published-only dan CAS `updated_at` pada edit/hapus.
  Tolak field internal/mass assignment, jenis aset keliru dan URL tidak aman.
- DTO kartu tidak membawa body; DTO detail terpisah tidak membawa audit fields,
  status admin, storage path, bucket, session atau signed URL.
- Detail memakai anonymous client dan filter published walaupun pembukanya admin.
  Tidak ada preview draft publik atau cookie-based public cache.
- Revalidate home, admin Riset dan detail yang bersangkutan setelah create/edit/
  publish/unpublish/delete. Penggantian/hapus aset juga mencakup detail yang
  terpengaruh; gateway aset mempertahankan no-store/nosniff dan kebijakan referensi.
- Pertahankan fresh/no-store reads agar unpublish tidak menyajikan artikel lama.
  Uji direct visit dan client navigation; jangan menganggap revalidate('/') sudah
  cukup untuk route detail baru.

## Admin

- Menu tetap empat bagian. Riset mendapat textarea **Isi artikel (opsional)**,
  helper paragraf/limit, dan pemisahan jelas antara ringkasan dengan body.
- Label lama "Label tombol" dijelaskan menjadi label lampiran/tautan sumber;
  tombol kartu internal selalu "Baca selengkapnya".
- Pertahankan native disclosures, status/order, error/pending, isian gagal,
  pilihan aset terbaru, alt, confirmation serta stale-write rejection.
- Tidak ada public signup, role tambahan, review queue atau penjadwalan.

## Stack, struktur dan gaya kode

Tetap Next 16.4.6/React 19.3.1/TypeScript, Supabase Auth/PostgreSQL/private
Storage, pnpm 10.24.0 dan Node 24.22.1. Tidak ada dependency baru.

Lokasi rencana:

- `supabase/migrations/`: migrasi baru; `supabase/tests/`: constraints/RLS.
- `src/lib/admin/`: kontrak, validasi, metadata kartu dan pembacaan detail.
- `src/app/publikasi/[id]/page.tsx`: detail Server Component.
- `src/components/admin/ResearchEditor.tsx`: body dan bantuan editor.
- `tests/unit/`, `tests/integration/`: regresi; `docs/`: panduan/evidence.

Ikuti single quotes, semicolon, alias `@/`, Server Components default dan batas
DTO yang sudah ada. Contoh rendering aman (bukan implementation commit):

```tsx
{paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
```

## Commands dan strategi verifikasi

Jalankan dari root dengan Node proyek dan explicit local env; jangan membaca/
menyalin `.env.local` untuk konfigurasi test:

```powershell
$env:PATH = (Resolve-Path '.tools/node-v24.22.1').Path + ';' + $env:PATH
node --test 'tests/unit/*.test.ts'
pnpm lint
pnpm typecheck
pnpm build
pnpm audit
pnpm test:ui
& '.tools/supabase-cli-3.6.0/supabase.exe' test db --workdir '.tools/supabase-phase2-local' --network-id gibei-phase2-local
```

Browser: server dengan URL/key local overrides dan `UI_BASE_URL`/
`LOCAL_APP_URL` loopback; fixture akun ignored. Paket Playwright/axe mengikuti
test lokal yang ada. Jalankan test DB hanya setelah migrasi/test baru benar-benar
tersalin dan diaplikasikan ke stack lokal; jangan mengklaim coverage dari test lama.
Validasi command apply lokal via CLI `--help` sebelum eksekusi. Tidak reset stack
review pengguna; rollback diuji di database disposable terpisah.

TDD: test merah per slice, lalu perubahan minimum. Unit mencakup validation,
DTO, URL/teks aman dan revalidation. SQL mencakup upgrade data lama, batas body,
RLS anonymous/non-admin/admin. Browser production mencakup create/edit artikel,
klik kartu/tab yang sama, isi/lampiran aktual, draft URL/metadata denial, unpublish
setelah pernah dibaca, unknown ID 404, unavailable, mobile/keyboard/axe.
Perubahan ekspektasi CTA riset adalah perubahan yang disengaja; assertion
unduhan dipindahkan ke detail, bukan dihapus. Semua regresi tiga section lain,
login, status pages dan aset tetap berjalan.

## Batas kerja dan acceptance

**Selalu:** perubahan kecil, sumber Next terpasang, validasi server, bukti aktual,
preservasi data pengguna, local-only, satu file/satu pesan bila commit diminta.
**Minta persetujuan:** spec/plan ini termasuk migrasi lokal dan perubahan CTA;
dependency/editor rich-text/slug serta remote deployment memerlukan izin terpisah.
**Jangan:** remote migration/reset, service-role client, edit `.env.local`,
commit kredensial, mengarang artikel, melemahkan tes, mengubah checklist pribadi
pengguna, merombak tiga section lain, atau menandai Fase 4 selesai.

Selesai bila semua perilaku di atas terbukti, konten lama tetap utuh, published
detail/asset benar, draft/metadata aman, quality gates lulus dan pengguna menyetujui
review. Rencana dan asumsi telah disetujui sebelum implementasi A1.
