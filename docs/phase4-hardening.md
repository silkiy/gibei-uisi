# Fase 4 — hardening setelah audit

Baseline audit: PR #91 (`a05a3d7`). Pengguna kemudian meminta seluruh temuan lokal
dibereskan. Dokumen ini melengkapi, bukan menghapus, pengukuran awal dalam
[laporan audit](phase4-admin-audit.md). Deployment hosted tetap tidak dilakukan.

## SEC-01 — Header dan CSP

- Semua route mendapat `nosniff`, X-Frame-Options DENY,
  Referrer-Policy strict-origin-when-cross-origin, serta larangan kamera,
  mikrofon dan geolocation.
- HSTS `max-age=31536000` berlaku pada host HTTPS saja; tidak ada
  includeSubDomains/preload. Browser mengabaikannya pada HTTP loopback.
- Proxy membuat nonce acak baru per request dan menimpa header nonce/CSP dari
  caller. CSP diteruskan ke Next agar script framework diberi nonce, lalu
  dikirim pada respons. Tidak ada unsafe-inline script atau unsafe-eval pada
  production. Base/form/connect dibatasi same-origin; object/frame embedding
  dilarang. Image lokal/data/blob dan font lokal diperbolehkan.
- Style attributes tetap diizinkan karena Next Image/komponen memakai inline
  styles. CSP tidak diklaim meniadakan semua XSS/CSS injection.
- Root memakai dynamic rendering agar nonce tidak dibekukan pada HTML statis,
  termasuk login/404. Ini tradeoff caching/rendering yang disengaja; public
  home sebelumnya sudah dinamis. Markup/layout tidak didesain ulang.

## SEC-02 — Sesi admin server-only

- Kedua pembuat SSR client (server dan proxy) memakai cookie **HttpOnly,
  SameSite=Lax**, serta **Secure pada production**. Development HTTP lokal tidak
  memakai Secure.
- Helper public client stateless: tidak menyimpan sesi, tidak auto-refresh dan
  tidak memproses token pada URL. Tidak ada browser-admin Supabase client.
- Refresh dilakukan per request oleh server/proxy; getUser + membership aktif
  tetap batas izin, bukan hanya validitas JWT/getClaims.
- Respons admin memakai private/no-store; callback refresh proxy tetap
  menerapkan cache headers Supabase. Tidak boleh menambahkan CDN minimum TTL
  pada respons bersesi atau membagikan client user pada module scope.
- HttpOnly bukan keharusan universal Supabase. Ini sesuai arsitektur aplikasi
  **server-only admin**; browser-auth/OAuth/recovery UI baru harus ditinjau ulang
  sebelum memakai helper public. Tidak ada alur recovery UI baru pada pekerjaan ini.

## SEC-03 — Hook password, throttling dan recovery

Uji HTTP menemukan limit IP GoTrue lokal tidak diterapkan bila header limiter
tepercaya belum disetel. Karena itu konfigurasi angka limiter saja tidak
dianggap bukti perlindungan.

Migrasi `20261217050000_admin_password_attempt_guard.sql` menyediakan Password
Verification Hook resmi. State disimpan di PostgreSQL, satu row per Auth user,
tanpa email/password/IP/token. RLS dan grants hanya mengizinkan Auth service;
anon/authenticated tidak dapat membaca/memanggil hook atau me-reset counter.

**Ketersediaan hosted:** dokumentasi Auth Hooks mencantumkan Password Verification
Attempt untuk **Teams/Enterprise**, bukan Free/Pro. Local GoTrue mendukungnya
untuk rehearsal ini. Tidak ada upgrade berbayar, pemeriksaan paket akun atau
aktivasi remote. Pada Free/Pro jangan mengandalkan hook ini: verifikasi limiter
token provider dan gateway/anti-abuse hosted yang tersedia, atau sepakati desain
alternatif sebelum deployment. Jangan menyatakan guard aktif hanya karena tabel
dan function berhasil dimigrasikan.

- **10 kegagalan dalam window tetap 5 menit** menutup password sign-in berikutnya
  untuk akun itu sampai window berakhir, termasuk tebakan password yang benar.
- State dikunci per row sehingga concurrent failures tidak kehilangan hitungan.
  Percobaan saat tertutup tidak memperpanjang window. Login berhasil pada window
  yang tidak tertutup mengosongkan hitungan gagal.
- Batas berlaku pada Auth service, termasuk akses langsung ke token endpoint,
  bukan hanya form Next atau satu proses Node. Spoof IP tidak me-reset row.
- Ini account cooldown, bukan throttle CPU/network atau global request limiter.
  Penyerang yang mengetahui email dapat sengaja mengganggu login hingga sisa
  window habis. Sesi sah yang sudah ada **tidak dicabut** oleh hook.
  Edge/IP throttling tetap diperlukan untuk volumetric abuse; jangan mengklaim
  hook menggantikan WAF atau bukti semua endpoint provider dilimit.
- Form login menolak credential duplikat/unknown fields. Error provider 429
  punya pesan retry aman; penolakan account hook tetap generic agar tidak
  mengungkap status akun.
- Resep config lokal: `supabase/config.hardening.example.jsonc`. File contoh
  tidak otomatis mengubah project hosted. Signup/anonymous signup mati,
  refresh rotation hidup, password policy, expiry recovery 300 detik dan
  batas provider eksplisit. Capture SMTP lokal bukan email produksi.
  CLI dapat menaikkan email quota khusus capture lokal; angka pada file contoh
  bukan bukti email throttling hosted telah diterapkan.
- Recovery provider diuji pada akun disposable: email terkirim ke capture
  lokal, redirect sesuai allowlist, token sekali pakai, password lama ditolak,
  password baru diterima, token consumed/expired ditolak. Tidak ada password,
  token atau isi email dalam output tes/commit.

## Urutan apply dan rollback

1. Pada target lokal yang disetujui, apply migrasi dahulu dan jalankan SQL/RLS.
2. Baru aktifkan Password Verification Hook Postgres dengan URI
   `pg-functions://postgres/public/hook_password_verification_attempt`.
   Migrasi **tidak** mengaktifkan hook Auth secara otomatis.
3. Uji login valid/non-admin, kegagalan/cooldown, refresh/logout dan recovery.
4. Rollback: nonaktifkan hook di Auth dahulu. Kemudian, bila benar-benar perlu:
   `drop function public.hook_password_verification_attempt(jsonb);`
   lalu `drop table public.password_attempt_windows;`.
   Ini menghapus riwayat counter, bukan user/admin/konten/Storage.
5. Untuk hosted diperlukan persetujuan deployment tersendiri, migrasi, aktivasi
   hook bila paket mendukungnya, konfigurasi SMTP/redirect dan pengukuran ulang
   HTTPS/CDN. Jangan menyalin config loopback atau credential capture ke hosted.

## Status verifikasi

- Red→green unit: header/policy/cookie/login parser dan pesan error.
- SQL guard: **146 assertion** termasuk baseline; dua reset bersih terbaru
  menerapkan kelima migrasi dan masing-masing lulus 146/146. Auth-service invocation juga
  diuji lewat HTTP, bukan hanya function owner di SQL.
- Recovery + actual hook: lulus pada stack disposable 55521/55522, termasuk
  kegagalan concurrent, larangan RPC caller biasa, spoof IP, proses Node baru
  dan login setelah cooldown.
- **130/130 unit**, build Webpack baru, typecheck, lint dan audit lulus.
  Salinan source production dibandingkan dengan source akhir (hanya CRLF/LF
  dinormalisasi), bukan mengandalkan build baseline sebelum hardening.
- Production browser membuktikan header/nonce baru, caller-header rejection,
  hydration/login, pemblokiran inline event handler, cookie HttpOnly/Secure/Lax,
  tidak ada token di document.cookie/localStorage, refresh/rotation server-side,
  respons admin no-store, logout dan penolakan akses setelah logout.
- Regresi serial seluruh empat menu/artikel, RLS/action replay/CSRF, invalidasi,
  file bytes, cleanup lintas proses/path race/20 MiB, login/status, axe,
  keyboard/200% reflow dan matrix beranda 320px–2560px lulus.
- Uji outage sumber sungguhan setelah hardening lulus: home fallback nonaktif,
  error detail berbeda dari 404, dan retry pulih setelah stack lokal kembali.
- SQL bootstrap dari panduan dan rollback/reapply guard dalam transaksi
  disposable lulus; Auth/admin counts dan content hashes rehearsal tetap sama.
- Reviewer fresh-context tidak menemukan masalah konkret pada kontrak yang
  diperiksa. Pengguna memilih melewati second opinion lintas model.
- Tidak ada assertion dilemahkan. Probe CSP awal memakai dynamic script yang
  memang dipercaya oleh strict-dynamic; probe dikoreksi menjadi inline handler
  yang benar-benar harus diblokir, bukan melonggarkan policy agar tes hijau.
  Batas paket hosted ditambahkan setelah pemeriksaan halaman Auth Hooks resmi.
- Tidak ada remote apply, dependency baru, service-role client, signup publik,
  role tambahan, rich text, bulk reorder atau perubahan `.env.local`.
- Baseline akhir stack review: 1 admin aktif, 8/4/3/2 published, seluruh seed
  article body tetap NULL, 0 aset dan 0 cleanup retired tertunda. Stack rehearsal
  berisi 0 Auth user, 0 membership dan 0 guard row setelah fixture dibersihkan;
  stack ekstra dihentikan. Hash `.env.local` cocok dengan baseline awal.

Engineering/verifikasi **lokal** Fase 4 selesai; human review dan deployment
berizin tetap terpisah. Tidak ada klaim hook aktif pada hosted Free/Pro,
email SMTP produksi terkirim, backup produksi direstore, atau TLS/CDN produksi
sudah diukur. Itu adalah handoff deployment, bukan alasan mengarang hasil tes.

## Sumber resmi yang dipakai

- Next terpasang: `dist/docs/01-app/02-guides/content-security-policy.md`,
  `headers.md`, `connection.md`.
- https://nextjs.org/docs/app/guides/content-security-policy
- https://supabase.com/docs/guides/auth/server-side/advanced-guide
- https://supabase.com/docs/guides/auth/auth-hooks/password-verification-hook
- https://supabase.com/docs/guides/auth/auth-hooks (ketersediaan paket)
- https://supabase.com/docs/guides/auth/rate-limits
- https://supabase.com/docs/guides/cli/config
- Perilaku versi lokal GoTrue `v2.199.0` diperiksa pada source resmi
  `internal/api/middleware.go`, `token.go` dan `apilimiter/apilimiter.go`;
  limiter header kosong melewati IP limiting, sehingga tidak ditutup hanya
  berdasarkan angka config.
