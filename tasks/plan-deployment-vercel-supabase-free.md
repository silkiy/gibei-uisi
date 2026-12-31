# Rencana persiapan Vercel + Supabase Free

Status: rencana teknis **disetujui pemilik** melalui pilihan
“Jalankan bertahap”, dimulai dari GRANT dan tes strict/legacy lokal.
Lingkup [spesifikasi](spec-deployment-vercel-supabase-free.md) sudah diizinkan.
Checklist rinci: [todo](todo-deployment-vercel-supabase-free.md).
Rencana lama `tasks/plan.md` dan `tasks/todo.md` adalah histori dan tidak ditimpa.

## Hasil yang dituju

Siap diuji pada Vercel Preview dengan Supabase staging, tanpa menurunkan batas
upload atau memberi browser token sesi. Produksi baru boleh berjalan setelah
validasi hosted, restore rehearsal dan persetujuan cutover.
Tidak ada perintah hosted atau pembacaan `.env.local` dalam tahap lokal ini.

## Urutan dan dependensi

```text
P0 kontrak dan isolasi target
 └─ P1 GRANT eksplisit + strict-grants regression
     ├─ P2 bukti signed quarantine/race (go/no-go)
     │   └─ P3 intent schema + lifecycle
     │       └─ P4 create upload server
     │           └─ P5 replacement + recovery
     │               └─ P6 browser transport + CSP
     └─ P7 kontrak CAPTCHA server
         └─ P8 widget + CSP + browser login
P6 + P8 → P9 readiness/preflight → P10 runbook → P11 regresi lokal
P11 + izin/konfigurasi pemilik → P12 staging hosted → P13 cutover terpisah
```

Tidak perlu agent paralel. Tes yang memakai akun/data sama tetap serial.
P2 dilakukan lebih awal karena perilaku signed token/replay memengaruhi schema;
tidak membangun UI lebih dulu lalu menambal kelemahan race belakangan.

## Keputusan teknis

### GRANT

Migrasi additive mempertahankan SELECT anon dan CRUD authenticated pada hanya
`divisions`, `members`, `research`, `documentation`, `assets`, dengan RLS tetap
sebagai otorisasi baris. Tidak menyentuh default privileges seluruh schema.
Tes membaca privilege aktual dan mencoba operasi sebagai anon/non-admin/admin,
bukan sekadar mencari kata GRANT pada source.

Runner reproduksi disimpan di `tests/integration/`, tidak bergantung pada wrapper
pribadi `.tools`. Wajib opt-in reset, direktori disposable terpisah, port lokal
tertentu dan reject linked remote/env URL non-loopback. Tidak reset stack review.
Jalankan mode automatic grants off/on dan verifikasi urutan semua migrasi.

### Upload karantina

Tetapkan kontrak JSON kecil dengan field allowlist dan batas byte request.
Intent disimpan sebagai sumber kebenaran untuk pemilik, kind, metadata/nama,
ukuran yang diharapkan, operasi create/replace, target versi/path lama, random
quarantine path, random final path, expiry, state, claim dan hasil.
Nama/path/ID internal tidak dapat dipilih caller.

State minimal harus membedakan menerima upload, finalisasi yang diklaim, applied,
failed/expired, serta cleanup pending/complete. Transisi atomik SQL:

- intent hanya untuk admin aktif, slot/jumlah outstanding dibatasi secara atomik;
- satu claim finalisasi; retry tidak memulai operasi kedua yang bertentangan;
- identitas hasil tetap persisten meski HTTP response hilang;
- penerapan replacement memakai versi/path lama yang direkam, bukan memilih
  state terkini diam-diam saat finalize;
- path final terdaftar di lifecycle lama **sebelum** Storage write;
- cleanup tidak menghapus hasil aktif, dan applied tidak dilaporkan gagal total
  hanya karena cleanup/revalidation belum berhasil.

Signed capability hanya untuk bucket karantina privat dengan `upsert=false`.
Server mengambil byte secara bounded, memakai validator yang sudah ada dan
menulis byte tervalidasi ke path final berbeda. Jangan mempromosikan hanya
dengan metadata client atau Storage move tanpa bukti byte yang divalidasi sama.

**Gate P2:** buktikan Storage signed uploads benar-benar tunduk pada pembatasan
insert/overwrite yang dipakai desain. Token berumur dua jam tidak bisa diasumsikan
dibatalkan oleh frontend. Jika retirement/claim melarang upload lanjutan, guard
harus berlaku juga untuk request signed Storage dan mengunci transisi terhadap
insert yang sudah in-flight. Cleanup baru mengakui complete setelah tidak ada
objek dan tidak ada writer yang dapat datang terlambat. Jika ini tidak dapat
dibuktikan pada local Storage, berhenti dan revisi desain sebelum P3.

Jangan melepas guard `storage.objects` yang sudah ada. Perubahan fungsi/trigger
tambahan tetap perlu bukti staging terhadap managed Storage schema.

Ekstrak bagian persist tervalidasi dari handler lama hanya jika diperlukan
untuk reuse; tidak menyalin seluruh alur create/replace ke handler baru.
Endpoint multipart lama tidak dijadikan fallback besar di Vercel. Tentukan
perlakuannya eksplisit saat transisi; tidak menyisakan dua kontrak produksi yang
berbeda tanpa alasan.

### CAPTCHA

Gunakan script Turnstile resmi dan tipe lokal minimal; tidak perlu dependency
baru jika SDK resmi dapat diintegrasikan langsung. Site key publik, secret
provider tidak masuk aplikasi. Server memerlukan token valid secara bentuk/
ukuran sebelum auth request; validasi kriptografis/replay dilakukan provider.
Reset widget setelah submit gagal, expiry dan error. Jangan mengubah test
provider berbayar historis menjadi klaim Free tanpa pengujian yang sesuai.

Mode konfigurasi lokal dan produksi harus eksplisit; missing site key pada
produksi tidak boleh diam-diam mematikan CAPTCHA. Tidak ada disable flag yang
dianggap setara dengan bukti provider aktif. Recovery manual di dashboard tetap
tersedia bagi pemilik, dengan SMTP dan redirect yang sudah diverifikasi.

CSP hanya menambah origin Turnstile yang diwajibkan dokumentasi dan origin
Storage yang tervalidasi, bukan `*`/`https:` atau script `unsafe-inline`.
Public site tetap tanpa widget/network CAPTCHA yang tidak diperlukan.

### Readiness dan operasi

Preflight read-only memeriksa konfigurasi build target dan prasyarat, tanpa
mengungkap nilai secret atau memutasi remote. Endpoint readiness: small generic
JSON, no-store, bounded timeout, select minimal di tabel publik, successful empty
valid; tidak menganggap fallback home sebagai sumber data sehat.

Ini bukan health seluruh Supabase Auth/Storage. SMTP, provider CAPTCHA, limit,
trigger, bytes dan browser HTTPS harus diuji terpisah pada staging.
Jangan menambah dependency monitoring/CI/provider berbayar tanpa izin.

## Checkpoint

1. Setelah P1: bukti red→green strict grants dan seluruh SQL pada kedua mode.
2. Setelah P2/P3: tinjau bukti replay/race/quota; jangan lanjut bila asumsi gagal.
3. Setelah P4–P6: create/replace/delete file maksimum pada production browser,
   cookie-only auth, no public quarantine, recovery proses baru.
4. Setelah P7/P8: CAPTCHA dan CSP lolos keyboard/mobile/axe; tanpa token ditolak.
5. Setelah P9–P11: seluruh regresi, fresh migrations, build/runtime dan laporan.
6. P12: hanya dengan otorisasi hosted, target staging terkonfirmasi, key/domain/
   SMTP/backup tersedia. Tidak melabeli siap produksi saat gate ini masih kosong.

## Risiko dan mitigasi

| Risiko | Mitigasi / kondisi berhenti |
| --- | --- |
| Signed capability replay atau late insert | P2 membuktikan guard, transaksi dan cleanup; stop bila tidak aman |
| Managed Storage trigger tidak kompatibel | Rehearsal hosted wajib; jangan menghapus race guard |
| `.env.local` sekarang berisi hosted | Jangan memuatnya pada tes; fixture lokal eksplisit dan target guard |
| Quota Free/pause/egress | Outstanding upload cap, cleanup bounded, monitoring dan backup eksternal |
| CAPTCHA provider belum aktif | Tidak mengklaim aman hanya dari widget; direct Auth negative tests staging |
| Perubahan kehilangan stale guard | Simpan target version/path dalam intent; concurrent replacement test |
| Runtime/data source berbeda | Build untuk target nyata; fresh production build dan hosted HTTPS smoke |
| Scope terlalu besar | Pekerjaan per slice 3–5 file; pecah bila bertambah, tanpa refactor tetangga |

## Prasyarat pemilik sebelum staging

- Pilih paket Vercel/domain dan target Preview yang tidak memakai DB produksi.
- Sediakan site key Turnstile lewat konfigurasi privat yang sesuai, secret lewat
  Dashboard Supabase, tanpa mengirim secret dalam percakapan.
- Tentukan SMTP, backup/restore owner, alert recipient dan strategi konten contoh.
- Izinkan pemeriksaan hosted read-only terlebih dahulu; migrasi/config/cutover
  adalah otorisasi terpisah yang menyebut target dan tindakan.

Tidak melakukan commit/push/merge otomatis. Jika diminta commit, satu file per
commit dengan pesan berbeda sesuai preferensi pemilik.
