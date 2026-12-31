# Panduan operasional admin GIBEI UISI

## Batas dan prasyarat

- Satu akun admin aktif, empat menu: **Divisi**, **Pengurus**, **Riset**,
  **Dokumentasi**. Tidak ada signup publik, antrean review atau role tambahan.
- Divisi **Strategy** melakukan publikasi secara organisasi. Operator tetap
  memakai menu Riset dan akun admin yang sama; nama divisi bukan izin database.
- Node `24.22.1`, pnpm `10.24.0`, Docker Desktop dan Supabase CLI untuk lokal.
  Paket CLI bukan dependency aplikasi. Gunakan versi CLI yang telah diverifikasi
  dalam laporan Fase 4 sebelum mengikuti contoh perintah.
- Jangan menjalankan reset, bootstrap, migrasi atau restore pada produksi.
  Dokumen ini bukan izin mengubah hosted Supabase.

## Persiapan lokal bersih

1. Gunakan checkout aplikasi dan direktori kerja Supabase disposable **baru**,
   bukan database review yang berisi akun/konten pribadi. Pastikan direktori
   tersebut diabaikan Git. Jalankan `supabase init --workdir <DIR_DISPOSABLE>`.
2. Pada config hasil init, tetapkan project ID unik dan port yang tidak terpakai.
   Nonaktifkan public signup (`auth.enable_signup=false`). Salin lima file dari
   `supabase/migrations/` serta `supabase/tests/` ke direktori `supabase` di sana.
   Tidak ada seed tambahan: data contoh dimasukkan oleh migrasi pertama.
3. Periksa port, project ID dan daftar migrasi, lalu:

   ```sh
   supabase start --workdir <DIR_DISPOSABLE>
   supabase db reset --workdir <DIR_DISPOSABLE> --yes
   supabase test db --workdir <DIR_DISPOSABLE>
   ```

   Pada CLI `3.6.0`, reset ini bertarget lokal secara default. Jangan menambahkan
   `--linked`, `--db-url`, atau menjalankan `db push`. Gunakan nama network yang
   sama pada seluruh perintah bila stack memakai `--network-id`.
4. Reset menghapus data/Auth pada target lokal. Sebelum ada data nyata, reset
   ulang dan tes ulang untuk memeriksa reproducibility. Harapkan 8 Divisi,
   4 Pengurus, 3 Riset, 2 Dokumentasi contoh; body artikel NULL, aset kosong,
   dan **belum ada akun admin**. Jangan reset lagi setelah bootstrap kecuali
   siap kehilangan akun/konten disposable tersebut.
5. Buat environment hanya pada checkout lokal yang memang belum dikonfigurasi:
   salin `.env.example` ke `.env.local` **hanya jika file belum ada**. Isi URL lokal
   dan publishable key milik stack tersebut. Jangan menyalin env review/produksi.
   Status CLI dapat berisi credential istimewa: lihat privat, jangan tempel ke
   issue, chat, screenshot atau log Git. Aplikasi hanya membutuhkan:
   `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
6. `pnpm install --frozen-lockfile`, `pnpm dev`; buka `/admin/login`.
   Jangan memakai service-role key di aplikasi. Bootstrap berikut dilakukan
   melalui pengelolaan Auth dan SQL operator tepercaya, bukan client publik.

## Membuat satu admin

1. Di Studio/Dashboard untuk **target lokal yang dipastikan benar**, gunakan
   pengelolaan Auth untuk membuat satu user dengan email milik operator dan
   password unik yang disimpan di password manager. Jika Studio lokal dinonaktifkan,
   aktifkan Studio lokal dahulu melalui konfigurasi stack. Jangan buka public
   signup demi bootstrap dan jangan memasukkan password ke SQL atau repository.
2. Catat **UUID Auth user**, bukan email, sebagai target. Periksa email/identitas
   secara privat sebelum memberi hak. Jalankan SQL berikut sebagai operator DB
   tepercaya setelah mengganti placeholder. Jangan menjalankannya lewat browser
   aplikasi atau publishable-key API.

   ```sql
   begin;
   do $bootstrap$
   declare target uuid := '<AUTH_USER_UUID>'::uuid;
   begin
     if not exists (select 1 from auth.users where id = target) then
       raise exception 'Auth user tidak ditemukan';
     end if;
     if exists (select 1 from public.admins
                where is_active and user_id <> target) then
       raise exception 'Admin aktif sudah ada; jangan timpa kepemilikan';
     end if;
     insert into public.admins (user_id, is_active)
       values (target, true)
       on conflict (user_id) do update set is_active = true;
   end
   $bootstrap$;
   select count(*) as active_admins from public.admins where is_active;
   commit;
   ```

   Hasil harus tepat `1`. Unique index `admins_one_active` juga menolak admin
   kedua, termasuk race. Jika ada error, rollback; jangan menghapus constraint
   atau menonaktifkan pemilik lama tanpa prosedur serah-terima terpisah.
3. Login pada `/admin/login`; pastikan empat menu terlihat. Logout lalu pastikan
   URL admin tidak bisa dipakai tanpa sesi. Akun Auth biasa tanpa membership
   admin tidak boleh bisa masuk. Jangan menaruh tautan admin pada header publik.

Untuk hardening, apply migrasi guard dahulu, lalu aktifkan Password Verification
Hook Postgres sebagaimana [panduan hardening](phase4-hardening.md). Tanpa aktivasi,
migrasi saja belum melindungi percobaan password. Jangan membuang counter agar
tes/login selalu “hijau”. Setelah 10 password salah, tunggu hingga window 5 menit
berakhir; percobaan saat tertutup tidak memperpanjangnya dan sesi yang sudah sah
tidak dicabut. Ini memiliki risiko gangguan login yang perlu diketahui operator.
Hook ini tersedia lokal, tetapi pada hosted mensyaratkan Teams/Enterprise menurut
dokumentasi saat audit. Jangan upgrade berbayar atau mengasumsikan Free/Pro
mendukungnya; verifikasi provider/gateway limiter atau sepakati alternatif dahulu.

## Mengelola konten

| Menu | Isian utama dan aturan |
| --- | --- |
| Divisi | Judul, deskripsi, ikon yang tersedia, sorot kartu, status, Urutan. Sorot tidak memberikan hak akses. |
| Pengurus | Nama, jabatan, foto opsional. Jabatan adalah teks konten, bukan role akun. Tanpa foto memakai ilustrasi. |
| Riset | Kategori, tanggal sumber, judul, ringkasan, penulis, isi artikel opsional; sampul opsional; satu file atau tautan HTTPS sumber. |
| Dokumentasi | Gambar, alt informatif, caption opsional. Bukan model acara/registrasi; konten baru memerlukan upload gambar. |

1. Buka Tambah atau panel Edit. Simpan sebagai **Draft** untuk bekerja tanpa
   menampilkan konten publik. Draft tidak mempunyai public preview.
2. Tinjau isian dan ubah menjadi **Published** untuk menerbitkan; ganti ke Draft
   untuk menarik publikasi. Hapus memerlukan konfirmasi dan tidak dapat di-undo
   melalui UI. Backup diperlukan untuk pemulihan.
3. **Urutan** adalah integer `0..2147483647`; angka kecil muncul dahulu.
   Angka sama diperbolehkan; ID menjadi urutan kedua. Simpan tiap konten secara
   terpisah. Tidak ada drag-and-drop atau operasi multi-record atomik.
4. Form menyertakan versi `updated_at`. Jika tab lain sudah mengubah/menghapus
   data, penyimpanan lama ditolak. Catat salinan isian privat, muat ulang dan
   gabungkan secara sadar; jangan memaksa penimpaan versi.
5. Menutup panel Edit bukan menyimpan. Error validasi mempertahankan isian;
   simpan berhasil dahulu sebelum meninggalkan halaman.

Judul section, struktur/layout, disclaimer dan bagian publik lain tidak dapat
diubah dari form. Panduan naskah paragraf dan CTA internal:
[Artikel publikasi](publication-articles.md). Artikel Strategy tidak perlu menu
Blog atau user Strategy baru.

## File, gambar dan penghapusan

- Gambar JPEG/PNG/WebP maksimal **5 MiB**; PDF, PPT/PPTX, DOC/DOCX atau teks UTF-8
  maksimal **20 MiB**. Jenis ditentukan dari isi, MIME dan ekstensi; mengganti
  nama SVG/HTML/executable menjadi JPG tidak membuatnya diterima.
- Alt menjelaskan isi foto, bukan sekadar “gambar”. Caption opsional; jangan
  unggah dokumen dengan informasi privat untuk publikasi.
- File atau sumber riset saling eksklusif. Tautan hanya HTTPS; label tombol
  adalah label lampiran/sumber di detail. Kartu selalu “Baca selengkapnya”.
- **Lepaskan** menghapus pilihan/referensi dari konten setelah disimpan, bukan
  menghapus file dari Storage. Hapus aset yang masih direferensikan ditolak,
  baik referensi Draft maupun Published.
- **Ganti** mempertahankan ID aset. Semua konten yang berbagi ID dapat berubah;
  periksa seluruh pemakai sebelum mengganti.
- Pesan partial failure dapat berarti perubahan sudah tersimpan tetapi cleanup
  atau penyegaran belum selesai. Periksa kondisi terkini; jangan mengulang hapus
  sembarang path. Operator dapat memakai endpoint retry admin
  `POST /api/admin/assets/cleanup` tanpa job/path caller-supplied dari sesi admin
  same-origin. Tidak ada scheduler cleanup otomatis yang dijanjikan.

## Penyegaran, fallback dan pemeriksaan publik

Mutasi konten menyegarkan `/` dan menu admin; riset juga detail `/publikasi/[id]`.
Mutasi aset menyegarkan home dan pola detail publikasi. Tidak perlu endpoint
revalidate publik atau secret baru. Coba reload bila pesan menyebut penyegaran
belum selesai.

Query berhasil kosong tetap kosong. Saat DB tidak tersedia, home memakai contoh
pratinjau dan CTA publikasi nonaktif; itu bukan hilangnya data DB. Detail artikel
menampilkan error dengan Coba lagi, bukan artikel karangan. Unpublish/hapus
menutup detail termasuk metadata, meskipun Next dapat mengirim respons streaming
sebelum notFound.

## Foto untuk web dan pertumbuhan daftar

Batas gambar 5 MiB adalah pagar upload, bukan target ukuran foto yang dikirim ke
pengunjung. Sebelum mengunggah, editor sebaiknya membuat salinan JPEG/WebP yang
sudah dipotong sesuai kebutuhan, dengan lebar sekitar 1600 px; usahakan sampul
awal sekitar 200 KiB bila kualitasnya mencukupi. Simpan foto sumber terpisah.
Gateway tetap memeriksa publikasi setiap request; upload tidak otomatis membuat
rendition atau cache publik. Ukur byte/latensi foto asli melalui Network sebelum
menetapkan budget yang lebih ketat atau mengubah pipeline gambar.

Pantau jumlah konten dan aset yang dimuat admin. Sebelum dataset membesar, ukur
waktu query/render serta kelengkapan hasil, lalu tetapkan pagination dan ukuran
halaman sesuai penggunaan. Jangan menaikkan batas Data API atau mengaktifkan
cache sesi hanya untuk menyembunyikan daftar yang mulai lambat.

## Password, insiden dan backup

- Reset password bukan fitur aplikasi. Pemilik mengelolanya lewat mekanisme
  Auth resmi Supabase/Studio pada target benar, bukan mengubah kolom hash manual.
  Recovery email memerlukan SMTP, URL redirect dan email pemilik yang benar.
  Pengiriman email/expiry link hosted belum diverifikasi pada audit lokal ini.
- Jika akun diduga bocor: batasi akses deployment, minta operator tepercaya
  menonaktifkan membership admin dan mencabut sesi lewat Auth resmi, lalu rotasi
  password/kredensial yang terpapar. Password baru saja bukan bukti semua sesi
  lama sudah dicabut. Jangan membuat admin aktif kedua sebagai jalan pintas.
- Backup DB **dan** object Storage privat secara terkoordinasi sebelum perubahan
  berisiko; dump DB saja bukan backup bytes file. Simpan terenkripsi di luar Git.
  Catat versi migrasi, referensi aset, target, waktu dan kebijakan retensi.
- Uji restore di stack baru, cocokkan metadata dengan bytes, jalankan SQL/RLS
  dan browser checks. Jangan restore langsung ke produksi atau menimpa akun
  pemilik. Pemulihan backup produksi/PITR belum diuji; jangan menganggapnya siap.

## Sebelum deployment

Baca [audit awal Fase 4](phase4-admin-audit.md) dan
[hardening lanjutannya](phase4-hardening.md), termasuk tradeoff cookie server-only,
CSP dan account cooldown. Passing tests lokal bukan persetujuan produksi. Migrasi harus
mendahului app; deployment remote, DNS/TLS dan pengaturan hosted memerlukan
persetujuan tersendiri. Riwayat multi-admin/review/event pada draft lama tidak
mengubah scope aktif satu admin/empat menu.
