# Fase 4 — audit kontrak, keamanan dan kesiapan operasional

Baseline: merge PR #91, `main` **a05a3d7**.
Branch audit: `audit/admin-dashboard-phase-4`.
Audit ini tidak menambahkan fitur, mengubah autentikasi, atau mengklaim deployment
produksi sudah aman.

**Catatan histori:** bagian audit awal di bawah menggambarkan kondisi sebelum
pengguna meminta “bereskan semuanya”. Hardening berikutnya mengubah header,
cookie dan proteksi password lokal; implementasi/status terbaru berada di
[phase4-hardening.md](phase4-hardening.md). Jangan membaca SEC-01–03 di bawah
sebagai klaim bahwa kode hardening belum ada, atau bahwa hosted sudah diubah.

## Keputusan scope yang disetujui

1. Pertahankan kolom **Urutan** per record, optimistic concurrency melalui
   `updated_at`, dan secondary sort `id`. Tidak ada bulk reorder transaction
   atau drag-and-drop. Ini menggantikan frasa “reorder transaction” P4-01;
   update satu record tetap satu write database atomik, bukan batch lintas record.
2. Divisi Strategy bertanggung jawab atas publikasi secara organisasi.
   Operator menggunakan menu Riset dan satu admin aktif yang ada. Tidak ada
   penambahan role, membership divisi, menu Blog, atau perubahan judul publik.
3. Body artikel plain text, internal detail, lampiran dan fallback sesuai PR #91.
   Fase 4 tidak mengembalikan CTA langsung file dari kartu.

## Model ancaman dan batas kepercayaan

| Batas/aset | Ancaman | Kontrol yang diperiksa |
| --- | --- | --- |
| Browser → Server Action | Identitas palsu, CSRF, mass assignment, stale overwrite | Verifikasi user + membership aktif di server; allowlist; original version; pemeriksaan Origin bawaan Next |
| Browser → asset handlers | Upload berbahaya, resource exhaustion, path tampering | Admin + same-origin, bounded multipart bytes, signature/MIME/extension/kind/size, generated path |
| App → PostgreSQL/Storage | Role escalation, draft/private leak, deletion race | RLS + grants, satu admin aktif, published references, reservation/retirement lifecycle |
| DB → publik | Stored XSS, metadata/private field leak | DTO allowlist, React escaping, published-only anonymous article reader, body-free card query |
| DB unavailable → UI | Konten contoh disalahartikan resmi | Home fallback berlabel + CTA nonaktif; empty dibedakan; error/retry detail |
| Pengelola → Auth/backup/deployment | Pengambilalihan akun, reset target salah, kehilangan file | Bootstrap UUID berpengaman, reset hanya disposable, backup DB + bytes, izin deployment terpisah |

## P4-01: kontrak lintas bagian

- Validator Divisi dan validator editorial berbeda modul tetapi mengikuti aturan
  status/order/allowlist yang sama. Tidak dilakukan refactor hanya untuk menyatukan
  kode yang sudah berfungsi.
- `status` hanya Draft/Published, `sort_order` integer nonnegatif dalam rentang DB.
  Jabatan Pengurus bukan otorisasi. ID/audit/owner/path/public flag tidak diambil
  dari form konten; operasi aset memakai allowlist terpisah.
- Mutasi ulang dari versi lama ditolak. Semua empat public reader memfilter
  published dan order `(sort_order,id)`; tidak ada klaim angka Urutan unik.
- Konten menyegarkan home/menu; riset detail; perubahan aset pola detail.
  Aman jika callback invalidasi gagal: hasil tersimpan dilaporkan secara eksplisit.
- Query sukses kosong tidak memunculkan seed kembali. Unavailable bukan empty.
  Sumber, file dan cover menggunakan safe projection; body tidak ikut query kartu.
- Rincian nama field/tes ada pada `tests/unit/divisions.test.ts`,
  `editorial-validation.test.ts`, `editorial-records.test.ts`, dan tes artikel/aset.

## P4-02: temuan dan hal yang belum ditutup

### SEC-01 — Header halaman belum ditetapkan

Pengukuran HTTP loopback production pada `/`, `/admin/login`, `/publikasi/res-1`
tidak menemukan CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy atau
Permissions-Policy. Respons aset 404 memiliki `X-Content-Type-Options: nosniff`.
Konfigurasi deployment dapat menambah header, tetapi belum diperiksa.

**Tindak lanjut sebelum produksi:** setujui kebijakan header dan uji pada target
HTTPS nyata; anti-framing (`frame-ancestors`/XFO), nosniff dan referrer policy
merupakan kandidat. CSP harus kompatibel dengan script/style Next, image dan
Supabase; jangan menyalin `script-src 'self'` tanpa pengujian hydration/login.
HSTS memerlukan HTTPS dan kepastian seluruh subdomain sebelum includeSubDomains.
Ketiadaan header saja bukan bukti exploit clickjacking/XSS berhasil.
Tidak ada header keamanan yang dinonaktifkan oleh audit ini.

### SEC-02 — Cookie memakai default Supabase SSR, bukan HttpOnly

Login aktual HTTP lokal menghasilkan cookie auth dengan **SameSite=Lax,
HttpOnly=false, Secure=false**. Installed `@supabase/ssr` juga menetapkan
`httpOnly:false` secara default. HTTP localhost tidak membuktikan flag Secure
di HTTPS hosted; flag ini harus diukur ulang pada deployment.

**Dampak:** jangan mengklaim token tidak dapat dibaca JavaScript. XSS akan
berdampak lebih luas; escaping tetap wajib. Client browser Supabase tersedia,
sehingga memaksakan HttpOnly merupakan keputusan arsitektur/session lifecycle,
bukan edit kosmetik. Perlu persetujuan desain server-only versus browser auth,
kemudian tes refresh, expiry, logout dan recovery. Tidak ada perubahan cookie
atau klaim “semua cookie aman” pada fase audit ini.

### SEC-03 — Throttling dan recovery produksi belum dibuktikan

Tidak ditemukan throttle khusus aplikasi pada Server Action login. Config Auth
lokal menyatakan signup disabled serta beberapa limit provider; nilai lokal
email limit sangat tinggi untuk testing. Audit tidak melakukan brute force,
lockout, pengiriman recovery email atau load test. Nilai lokal bukan bukti
limit hosted melindungi login. Tidak ada password/reset token di laporan.

**Tindak lanjut:** tinjau limit password sign-in, proteksi credential stuffing,
proxy/IP trust, SMTP, allowed redirect dan expiry recovery pada target hosting.
Rate limiting baru memerlukan persetujuan; jangan menambahkan counter in-memory
yang tampak bekerja lokal tetapi tidak konsisten pada multi-instance.

### SEC-04 — Operasi dan batas lain

- Tidak ada scheduler cleanup periodik yang diverifikasi; retry admin bersifat
  manual. Pantau pekerjaan retired yang belum selesai sesuai panduan.
- Signature allowlist bukan antivirus atau bukti PDF/Office bebas malware.
  Proses editorial tetap harus meninjau lampiran sebelum publish.
- RLS adalah batas hak akses, bukan jaminan semua invariant form diterapkan
  identik pada direct DB writes oleh admin tepercaya. Jangan mengiklankan
  publishable key sebagai rahasia atau menonaktifkan RLS.
- Audit package manager hanya advisory yang dikenal; bukan jaminan supply chain
  bebas kompromi. Tidak ada dependency/install-script policy yang diubah.
- Backup/PITR hosted, monitoring/alert, TLS/CDN dan expired-session recovery
  belum diuji end-to-end pada produksi. Tidak ada pentest eksternal yang diklaim.

## P4-03: panduan dan rekonsiliasi

Panduan operator: [admin-dashboard.md](admin-dashboard.md), dilengkapi
[artikel publikasi](publication-articles.md).

Draft historis multi-admin, review queue, event model, dan rencana sebelum PR #91
bukan kontrak aktif. `.env.example` sudah memuat dua nama variabel yang diperlukan;
tidak perlu mengeditnya. Dokumen pribadi `docs/panduan-memahami-project.md`
tidak disentuh. Checklist human review yang diubah pengguna dipertahankan.

## Gate akhir audit awal (histori, sebelum hardening)

P4-01 dinilai terhadap mekanisme Urutan yang disetujui, bukan fitur batch baru.
P4-02 adalah audit dengan temuan terbuka, **bukan hardening produksi selesai**.
P4-03 memisahkan prosedur yang diuji lokal dari email/restore hosted yang belum
diuji. P4-04 dan human acceptance tidak boleh dicentang hanya karena tes lokal
lulus; SEC-01–03 perlu keputusan pemilik dan verifikasi sebelum deployment.

## Bukti eksekusi audit awal (histori)

| Pemeriksaan | Hasil |
| --- | --- |
| Unit pada source merge | 124/124 lulus |
| ESLint dan pnpm audit | Lulus; tidak ada advisory dikenal saat pemeriksaan |
| Typecheck | Lulus pada salinan source production terisolasi yang cocok dengan merge |
| Build | Build Webpack terakhir fitur publikasi dipakai ulang; seluruh source app/package/lock/config dibandingkan dengan merge, hanya CRLF/LF diabaikan; bukan build baru pada fase audit |
| Reset stack baru | Dua reset penuh, masing-masing empat migrasi + 131/131 SQL lulus |
| SQL bootstrap dari panduan | Owner valid + repeat diterima; UUID hilang/admin kedua ditolak; seluruh fixture rollback |
| Baseline clean stack | 8/4/3/2 record contoh, 0 aset, 0 admin setelah rehearsal; stack kemudian dihentikan tanpa menghapus volume |
| Article browser/API empat menu | Lulus pada putaran audit awal |
| Browser empat menu/aset/beranda | Putaran serial final lulus; CRUD, RLS/CSRF/action replay, stale guards, asset lifecycle/20 MiB, login/status, responsive/keyboard/axe dan full homepage |
| Header dan atribut cookie | Diukur dari production loopback; SEC-01/02 di atas |
| Secret scan | Source, migrasi, tes, config dan dokumen audit; tidak menemukan pola credential yang diperiksa; bukan scan seluruh histori Git |
| Link dokumen lokal/diff whitespace | Lulus |
| Baseline stack review setelah suite | 1 admin aktif, 8/4/3/2 published, 0 body fixture, 0 aset, 0 retired cleanup tertunda; hash `.env.local` tetap sama |

Reproduksi lingkungan menggunakan Node 24.22.1, pnpm 10.24.0, Supabase CLI
3.6.0, Chrome/Playwright dan axe yang sudah tersedia, tanpa dependency baru.
Stack review: API 55421/DB 55422; stack reset baru: API 55521/DB 55522;
app production terisolasi: 3102. Tidak mengubah app pengguna di port 3000.
Server test 3102 dihentikan setelah pemeriksaan; preview 3101 tidak dihentikan.
Perubahan repository hanya lima file dokumentasi/checklist; tidak ada app,
dependency, migrasi, auth policy, atau test source yang diubah.

Putaran browser pertama berhenti pada penantian pesan sukses hapus Divisi.
Saat itu probe cookie juga login/logout dengan akun admin yang sama; ini
berpotensi mengganggu sesi suite lain. Pemeriksaan auth dihentikan dari jalur
paralel, suite diulang serial dan lulus tanpa edit kode/assertion. Kegagalan awal tetap
dicatat, tidak dihapus atau dianggap otomatis sebagai bug produk yang diperbaiki.
Jangan menjalankan tes mutasi atau logout pada akun/stack yang sama bersamaan.

Belum ada uji outage baru pada putaran audit ini; bukti stop/start/retry dan
fallback pada fitur publikasi ada di `publication-articles-verification.md`.
Pembuktian recovery email/restore produksi, TLS, header pada hosting, throttle
sign-in hosted, audit seluruh histori secret dan pentest eksternal tetap di luar
hasil yang diklaim.
