# Spesifikasi kesiapan deployment: Vercel + Supabase Free

Status: **LINGKUP DISETUJUI pemilik** melalui “saya izinkan”, termasuk upload
karantina privat dan Turnstile + rate limit provider sebagai pengganti pendekatan
hook berbayar pada Free. Rencana teknis dan bukti implementasi tetap terpisah;
persetujuan ini **bukan bukti siap produksi atau izin penerapan hosted**.

## Tujuan dan keputusan

Permintaan pemilik: siapkan aplikasi agar benar-benar siap deployment.
Pilihan yang sudah dikonfirmasi: **Vercel** untuk aplikasi dan **Supabase Free**
untuk database/Auth/Storage. Paket Vercel belum ditentukan; rancangan tidak
mengandalkan fitur request besar berbayar/beta.

Pemilik mengonfirmasi project Supabase target **masih baru** dan konfigurasinya
sudah disimpan di `.env.local`. Nilai environment tidak dibaca/disalin oleh
perubahan dokumen ini; keadaan schema/data hosted belum diperiksa. Konfirmasi
tersebut bukan izin untuk migrasi/reset atau menjalankan tes mutasi ke hosted.
Jangan mengasumsikan `.env.local` masih menunjuk stack lokal sebelumnya.

Kontrak yang dipertahankan:

1. Satu admin aktif, empat menu, Draft/Published, Urutan per-record, artikel
   internal dan tampilan publik tetap dipertahankan.
2. Batas gambar 5 MiB dan dokumen 20 MiB tidak diturunkan.
3. Persiapan lokal/repository diizinkan; penerapan schema/config/data pada hosted,
   pembuatan akun layanan, pengisian secret, dan deployment perlu izin terpisah.
4. Penyesuaian arsitektur upload dan proteksi login di bawah disetujui secara
   eksplisit oleh pemilik setelah tradeoff dijelaskan.

Kriteria sukses dibagi dua: **siap diuji di staging** setelah bukti lokal lengkap,
dan **siap cutover produksi** setelah bukti hosted lengkap. Jangan mencampurkan
keduanya atau menandai checklist berdasarkan kelulusan lokal saja.

## Stack, struktur, dan gaya

Tetap Next.js 16.4.6, React 19.3.1, TypeScript, Supabase JS/SSR dan pnpm 10.24.0.
Tidak mengganti CMS/framework atau menambah provider penyimpanan.
Node lokal 24.22.1; dukungan runtime Node 24 di Vercel dan perilaku pin versi
harus diverifikasi, tidak diasumsikan identik dengan patch lokal.

- `src/app/`: Route Handlers dan Server Actions.
- `src/lib/admin/`: validasi, otorisasi, transaksi editorial/lifecycle.
- `src/lib/security/`, `src/proxy.ts`: CSP, cookie, nonce.
- `src/components/admin/`: komponen admin, upload dan login.
- `supabase/migrations/`: migrasi tambahan; jangan mengedit migrasi terapan.
- `supabase/tests/`, `tests/unit/`, `tests/integration/`: bukti perilaku.
- `docs/`: panduan operasional/deployment dan laporan bukti.
- `tasks/`: spesifikasi, rencana dan checklist per tahap.

Ikuti pola dependency injection dan respons aman yang sudah ada:

```ts
if (!isSameOrigin(request)) return jsonError(403, 'Invalid request origin.');
// Otorisasi dilakukan sebelum membaca body atau menyentuh Storage.
const admin = await deps.requireAdmin(supabase);
```

Jangan mencatat password, CAPTCHA token, signed capability, cookie, atau private
storage path. Pesan error ke pengguna tetap generik, dengan hasil parsial yang
jujur jika penyimpanan sudah berhasil tetapi cleanup/revalidation gagal.

## Perubahan yang diusulkan

### D1 — GRANT eksplisit, tetap memakai RLS

Tambahkan migrasi untuk SELECT publik dan CRUD authenticated pada lima tabel
konten/aset sesuai kontrak sekarang. Admin membership, tabel internal, RPC dan
Storage tidak dibuka secara global. Tetap pertahankan pemeriksaan `is_admin()`,
filter published dan pembatasan lifecycle.

Tes harus berjalan pada database disposable baru dengan
`api.auto_expose_new_tables=false` **dan** pada konfigurasi automatic grants lama.
Buktikan anon/non-admin tidak memperoleh mutasi/draft/akses tabel internal.

Catatan: safe DTO aplikasi bukan pembatasan kolom Data API. Perubahan ini tidak
menjanjikan privasi kolom owner UUID/path yang belum diimplementasikan.

### D2 — Upload besar tanpa melewati body Vercel

Vercel default membatasi request 4,5 MB. Buffer Next 21 MiB tidak mengatasi
batas gateway. Menaikkan paket/beta 20 MiB juga tidak menjamin file 20 MiB
ditambah multipart overhead dapat lewat.

Rancangan usulan:

1. Browser meminta intent upload melalui JSON kecil, setelah server memeriksa
   cookie admin, Origin, strict field allowlist, metadata dan batas ukuran.
2. Server membuat reservasi persisten dan signed upload capability untuk satu
   path acak dalam **bucket karantina privat**, bukan path aset terbit.
3. Browser mengirim byte langsung ke Supabase Storage memakai capability itu,
   tanpa JWT sesi, localStorage token, service-role key atau bucket publik.
   Capability sensitif, hanya dikirim ke admin dan tidak disimpan di log/browser
   storage. Ini berbeda dari signed URL download yang tetap tidak dipublikasikan.
4. Browser meminta finalisasi melalui JSON kecil. Server mengambil byte dari
   karantina dengan batas stream aktual dan timeout, lalu menjalankan validasi
   konten yang sudah ada: ukuran, signature/MIME, nama dan ekstensi.
   Metadata browser bukan sumber kebenaran. Klaim sukses upload bukan validasi.
5. Byte yang sudah divalidasi disalin/diunggah oleh server ke path final acak
   berbeda yang tidak pernah mendapat capability upload browser. Reuse
   lifecycle/reservation guard, immutable path, dan pemeriksaan konflik metadata
   yang sekarang. Penggantian tetap mempertahankan ID/kind dan tidak menghapus
   objek aktif yang menang dalam race.
6. Hanya setelah metadata final terkonfirmasi, aset dapat dipilih/dipublikasikan.
   Karantina tidak dapat direferensikan oleh konten atau dilayani endpoint aset.
7. Intent, finalisasi dan cleanup harus persisten, bounded dan idempotent;
   aman setelah restart/multiple instances. Cleanup menangani invalid, abandoned,
   expired, failed dan losing uploads tanpa menyentuh objek aktif.

Signed upload URL menurut dokumentasi berlaku dua jam. TTL itu bukan pilihan
aplikasi yang boleh diasumsikan pendek. Rencana detail wajib membuktikan token
replay, finalize ganda, concurrent cleanup, dan late upload tidak mengubah byte
final atau menciptakan orphan yang dinyatakan sudah bersih. Jangan menganggap
client callback membatalkan capability. Quota/retensi karantina dibatasi agar
upload terbengkalai tidak menghabiskan Storage Free.

Pertahankan `/api/assets/[id]` dengan otorisasi/referensi published dan streaming
respons; tidak mengembalikan signed download URL ke publik. Respons streaming
dikecualikan dari batas respons Vercel 4,5 MB menurut dokumentasi, tetapi
perilaku CDN/runtime aktual tetap wajib diuji dengan file 20 MiB.

CSP mengizinkan hanya origin Storage target yang diperlukan pada `connect-src`,
bukan `https:` atau wildcard seluruh Supabase. Sesi browser tetap server-only.

### D3 — Proteksi login yang kompatibel dengan Free

**Disetujui pemilik:** gunakan Cloudflare Turnstile
yang diwajibkan oleh Supabase Auth, bersama native Auth rate limits.

- Token CAPTCHA diteruskan oleh Server Action ke
  `signInWithPassword({ ..., options: { captchaToken } })`.
- Server memvalidasi field/token secara bounded. Widget reset setelah percobaan,
  expiry/error ditangani, keyboard/mobile/axe diuji.
- Site key publik disediakan melalui konfigurasi environment. Secret Turnstile
  hanya di konfigurasi Supabase Auth, tidak ditulis ke repository/browser.
- CAPTCHA wajib aktif di **provider**, sehingga memanggil Auth API secara
  langsung tanpa CAPTCHA tidak melewati proteksi. Widget UI saja tidak cukup.
- Tambahkan origin widget yang spesifik pada CSP script/frame/connect sesuai
  petunjuk provider tanpa `unsafe-inline`/`unsafe-eval` untuk script produksi.
- Native rate limits harus diuji pada hosted. Permintaan server-side bisa dihitung
  berdasarkan IP egress server; jangan percaya X-Forwarded-For dari caller atau
  mengklaim limiter per-user-IP tanpa bukti konfigurasi provider.
- Signup publik/anonymous signup mati, password policy, refresh rotation dan
  redirect allowlist tetap diwajibkan.

**Perubahan kontrak:** ini bukan cooldown akun persis 10 kegagalan dalam lima
menit. Hook Teams/Enterprise tidak diklaim aktif pada Free; migrasi hook lama
tidak dihapus dan bukti lokal historis tidak ditulis ulang. Jika cooldown identik
tetap wajib, berhenti dan putuskan alternatif provider/plan/arsitektur terlebih
dahulu. Limiter in-memory/server-action-only bukan pengganti perlindungan Auth API.

Turnstile adalah integrasi layanan baru dan memerlukan akun/key dari pemilik.
Tidak membuat akun, memasang dependency, atau mengisi secret tanpa persetujuan.
Utamakan SDK/script resmi dengan integrasi minimal; kebutuhan dependency harus
dijelaskan sebelum ditambahkan.

### D4 — Pemeriksaan readiness dan konfigurasi deployment

- Preflight memeriksa URL/key target yang benar, bukan artifact build localhost;
  direct `NEXT_PUBLIC_*` references dibekukan saat build.
- Konfigurasi Vercel memakai framework/runtime yang didukung, environment
  Preview/Production dipisahkan, region dekat DB bila didukung paket.
- Health/readiness tidak menganggap home HTTP 200 sebagai bukti database sehat:
  home memang fallback ke contoh ketika sumber konten gagal.
- Usulkan endpoint readiness ringan, read-only, no-store, bounded timeout,
  respons generik 200/503, tanpa account ID/count, detail schema atau provider.
  Bedakan liveness proses dari readiness akses data.
- Validasi refresh/logout, Origin Server Actions/upload, nonce/CSP dan cache
  lewat domain HTTPS aktual; jangan melonggarkan Origin dengan wildcard.
- Hindari menyiapkan cron/monitoring berbayar tanpa keputusan pemilik. Tentukan
  monitor, alert recipient, owner dan prosedur replay cleanup sebelum cutover.

### D5 — Runbook migrasi, backup dan rollback

Sebelum menerapkan hosted: identifikasi apakah target benar-benar baru atau
berisi data lama; periksa schema, migration history, RLS, bucket, Auth dan backup.
Jangan memakai project reference dari dokumentasi historis sebagai target.

Schema, konten, Auth identity/admin membership dan Storage bytes adalah empat
hal terpisah. Buat admin produksi dengan identitas/password pemilik, bukan
menyalin akun test, sesi, counter kegagalan atau local Auth signing keys.
Jika ada aset nyata, transfer bytes melalui Storage API dan rekonsiliasi metadata/
lifecycle secara terencana, bukan restore tabel storage/auth secara buta.

Migrasi pertama menerbitkan contoh 8/4/3/2 record. Pemilik harus memilih konten
mana yang dipertahankan/diganti/unpublish sebelum publikasi resmi; jangan
menghapus atau mengarang konten resmi otomatis.

Verifikasi kompatibilitas custom trigger pada `storage.objects` di staging
hosted. Jangan menghapus race guard hanya karena migrasi gagal.
Free memerlukan strategi backup independen yang diverifikasi; jangan mengasumsikan
fitur backup/PITR paket berbayar tersedia.

Runbook mencakup SMTP/recovery email sungguhan, domain dan redirect tetap,
quota/pause/egress Free, observasi pascaluncur, owner dan rollback aplikasi tanpa
rollback schema destruktif. Snapshot yang tidak pernah diuji restore bukan bukti
recovery. Preview jangan menggunakan database produksi untuk tes mutasi.

## Perintah dan strategi pengujian

Perintah dari root, dengan Node/pnpm sesuai `package.json`:

```powershell
node --test --test-reporter=spec 'tests/unit/*.test.ts'
pnpm lint
pnpm build
pnpm typecheck
pnpm audit
node .tools/phase4-stack.mjs review test
```

Wrapper `.tools` adalah fasilitas lokal diabaikan Git, bukan kontrak CI atau
perintah hosted. Setelah rencana disetujui, runner reproduksi strict grants dan
perintah verifikasi baru harus disimpan di repository dengan guard target lokal.
Jangan menghapus guard remote pada tes integrasi yang memutasi fixture.

TDD: tes reproduksi gagal dahulu, implementasi minimum, lalu regresi.
SQL menguji privilege/RLS dan state lifecycle; unit menguji validasi, bounded
request/stream, state transition dan safe response; integrasi memakai Storage/
Auth nyata lokal; browser produksi menguji UI, nonce/CSP, cookie dan alur
create/replace/delete. Tes mutasi akun/data yang sama berjalan serial.

Baseline sebelum perubahan: 130 unit dan 146 SQL, 13 suite integrasi serta
regresi UI publik lulus pada `36c8ada`. Itu baseline historis, bukan bukti D1–D5.

## Kriteria penerimaan

- [x] Pemilik mengizinkan persiapan lokal D1–D5 dan perubahan kontrak D2/D3;
      penerapan hosted/cutover tetap memerlukan izin terpisah.
- [x] Tes strict grants mereproduksi kegagalan sebelum D1, kemudian seluruh SQL
      lulus di database baru tanpa automatic grants dan konfigurasi lama.
- [ ] Gambar 5 MiB dan PDF 20 MiB dapat dibuat/diganti tanpa body besar ke Next;
      oversize/spoofed file ditolak, karantina tidak pernah publik.
- [ ] Replay capability, expiry, finalize ganda, stale replacement, deletion race
      dan restart cleanup terbukti tidak merusak byte/metadata aktif.
- [ ] Browser tidak menerima access/refresh token sesi dan public API tidak
      membocorkan signed download URL; CSP/HttpOnly/no-store tidak direlaksasi.
- [ ] CAPTCHA diwajibkan provider; token hilang/invalid/expired/replay ditolak;
      direct Auth bypass dan native throttling diperiksa di staging terotorisasi.
- [ ] Login/logout/recovery, empat menu, Urutan, Draft/Published dan artikel
      internal tetap bekerja; unit/SQL/integration/browser/build/lint lulus.
- [ ] Readiness membedakan sumber unavailable dari publikasi sengaja kosong,
      no-store dan tidak membocorkan data/konfigurasi.
- [ ] Runbook backup/restore, migrasi, konten resmi, observasi dan rollback siap.
- [ ] Vercel Preview + Supabase staging membuktikan TLS/cookies, CSP/Origin,
      upload/download 20 MiB, Storage trigger dan recovery email sebelum produksi.
- [ ] Pemilik menyetujui cutover setelah melihat bukti hosted; belum diizinkan
      hanya karena checklist lokal selesai.

## Batas kerja

- Selalu: diff kecil, tes nyata, additive migration, least privilege, bukti jujur.
- Minta izin: penerapan hosted, perluasan schema/arsitektur di luar spesifikasi
  yang disetujui, dependency, CI config, key/akun layanan, biaya dan publikasi
  konten resmi.
- Jangan: edit `.env.local`, salin secret test ke produksi, reset hosted, grant
  ALL global, lepas RLS, service-role client browser, hapus tes/guard, tambah role/
  menu atau deploy tanpa persetujuan.
- Commit jika diminta mengikuti preferensi pemilik: satu file per commit dengan
  pesan berbeda. Tidak auto-merge/push/deploy.
- Dokumen historis `tasks/plan.md`/`tasks/todo.md` tidak ditimpa. Setelah spesifikasi
  disetujui, buat rencana/checklist deployment terpisah yang ditautkan ke sini.

## Pertanyaan terbuka

1. D2 dan D3 telah disetujui. Akun/key Turnstile belum disediakan dan aktivasi
   provider belum diverifikasi; tidak menganggap persetujuan sebagai aktivasi.
2. Target dikonfirmasi baru, dengan konfigurasi di `.env.local`. Pemeriksaan
   read-only hosted dan penerapan migrasi/config tetap menunggu izin terpisah.
   Tidak perlu mengirim password/API secret melalui percakapan.
3. Domain, paket Vercel, akun Turnstile, SMTP dan owner monitoring/backup?
   Boleh diisi bertahap; bukan alasan mengklaim hosted sudah diverifikasi.

## Referensi resmi yang diperiksa

- [Vercel request/response/runtime limits](https://vercel.com/docs/functions/limitations)
- [Supabase signed upload capability: dua jam](https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl)
- [Supabase CAPTCHA](https://supabase.com/docs/guides/auth/auth-captcha)
- [Supabase Auth rate limits dan IP forwarding](https://supabase.com/docs/guides/auth/rate-limits)
- [Supabase Auth Hooks dan batas paket](https://supabase.com/docs/guides/auth/auth-hooks)
- [Data API grants vs RLS](https://supabase.com/docs/guides/database/hardening-data-api)
- [Storage managed schema](https://supabase.com/docs/guides/storage/schema/design)
- Installed `node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`
  dan `environment-variables.md`; baca ulang panduan terkait sebelum implementasi.
