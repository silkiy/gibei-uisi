# Panduan artikel publikasi

## Untuk admin

1. Masuk melalui `/admin/login`, lalu pilih **Riset**.
2. Buka **Tambah konten**, atau **Edit** pada publikasi yang sudah ada.
3. Isi kategori, tanggal sumber, judul, **Deskripsi** (ringkasan kartu), penulis
   dan urutan seperti sebelumnya.
4. Isi **Isi artikel (opsional)** untuk naskah lengkap. Maksimal **50.000 karakter
   Unicode**; baris kosong memisahkan paragraf. HTML/Markdown tidak diproses:
   `<b>teks</b>` ditampilkan sebagai tulisan literal, bukan format tebal.
   Baris CRLF dari browser dinormalisasi menjadi LF sebelum disimpan.
5. Tambahkan sampul bila diperlukan; gunakan alt informatif pada aset gambar.
6. Opsional: pilih satu file PDF/slide/document **atau** isi tautan HTTPS sumber,
   bukan keduanya. **Label tombol** adalah label lampiran/sumber di halaman
   detail, bukan label kartu beranda.
7. Simpan sebagai **Draft** dahulu. Draft tidak dapat dibaca melalui URL publik,
   termasuk ketika URL tersebut dibuka dari browser admin.
8. Ubah status menjadi **Published** lalu simpan. Kartu beranda menampilkan
   **Baca selengkapnya**, yang membuka `/publikasi/[id]` di tab yang sama.
9. Periksa halaman detail dan lampirannya sebagai pengunjung. Mengubah judul
   tidak mengganti ID/URL. Edit isi, unpublish dan hapus tetap memakai pengecekan
   versi untuk menolak penyimpanan dari form kedaluwarsa.

Menutup panel Edit tidak membuang isian yang belum disimpan. Kesalahan validasi
tidak mengosongkan form. Jika data sudah berubah, muat ulang dan tinjau versi baru
sebelum menyimpan ulang; jangan menimpa perubahan secara paksa.

## Materi lama dan kondisi khusus

- Publikasi published tanpa body tetap mempunyai halaman detail yang berisi
  ringkasan dan pesan **Isi artikel lengkap belum ditambahkan.** Lampiran atau
  sumber yang sudah ada tetap tersedia. Sistem tidak mengarang artikel.
- Tanpa lampiran/sumber, bagian tersebut tidak ditampilkan; artikel tetap bisa
  dibaca. Disclaimer edukasi tetap tampil dan tidak dapat diedit lewat form.
- Draft, unpublish, dihapus atau ID tidak dikenal: halaman tidak ditemukan.
  Next dapat melakukan streaming sebelum notFound; jangan mengandalkan status
  HTTP 404 saja untuk memastikan perlindungan data. Konten dan metadata draft
  tetap tidak boleh dikirim.
- Sumber data terputus: halaman detail menampilkan **Publikasi belum dapat dimuat**
  dan **Coba lagi**, bukan artikel statis pengganti. Beranda tetap memakai contoh
  pratinjau dengan CTA nonaktif sesuai kebijakan fallback sebelumnya.
- Gateway `/api/assets/[id]` tetap mengendalikan akses file/gambar; path Storage,
  bucket dan signed URL tidak dikirim ke browser.

## Batas fitur

Satu admin dan empat menu tetap. Tidak ada menu Blog, slug judul, rich-text editor,
komentar, akun publik, review queue, jadwal terbit atau migrasi remote.
URL versi awal menggunakan ID stabil. Source/file tetap saling eksklusif.
HTML tidak dieksekusi; gunakan paragraf teks. Preview draft publik belum tersedia.

## Urutan deployment

Lihat `docs/publication-articles-migration.md`: migrasi kolom harus mendahului
deployment aplikasi yang membacanya. Semua pengujian pada pekerjaan ini lokal;
merge kode tidak menerapkan migrasi ke hosted Supabase. Jangan mengubah
`.env.local`, menjalankan reset atau menerapkan remote tanpa izin terpisah.

## Local review dan pengujian

Preview: `http://127.0.0.1:3101/admin/riset`. Akun lokal tetap disimpan dalam
fixture ignored; jangan menyalin kredensial ke dokumen atau commit.

Setelah menyalakan Docker Desktop, launcher lokal yang sudah ada dapat dipakai:

```powershell
& '.tools/supabase-phase2-local/start-manual-review.ps1'
```

Launcher memakai salinan sumber terisolasi yang telah diperbarui untuk review
fitur ini, bukan server pengguna di port 3000. Jika meninjau commit/branch lain,
sinkronkan salinan sumber terlebih dahulu; launcher tidak melakukan git pull.

Tes khusus (dengan Node 24.22.1, fixture dan modul Playwright/axe yang tersedia):

```powershell
$env:LOCAL_SUPABASE_FIXTURE = (Resolve-Path '.tools/supabase-phase2-local/test-accounts-private.json').Path
$env:LOCAL_APP_URL = 'http://127.0.0.1:3102'
node --test 'tests/unit/*.test.ts'
node tests/integration/research-articles.mjs
```

`research-article-unavailable.mjs` memerlukan
`ALLOW_LOCAL_SUPABASE_STOP=1`; tes ini menghentikan **hanya stack disposable**
sementara, memeriksa fallback dan retry, lalu menyalakannya lagi tanpa reset.
Jangan menjalankannya ketika orang lain sedang memakai stack review.
