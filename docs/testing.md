# Kontrak pengujian v2 — Next.js + Supabase

Panduan ini berlaku untuk aplikasi aktif. Panduan dan angka tes Payload v1
tersimpan sebagai [arsip](archive/testing-payload-v1.md); jangan gunakan perintah
atau hasil arsip sebagai bukti kelulusan aplikasi ini.

## Instalasi dari checkout bersih

Gunakan Node **24.22.1**, pnpm **10.24.0**, serta lockfile repo. Playwright
**1.64.1**, axe Playwright **4.14.1**, Pa11y **10.0.0**, dan Lighthouse **13.9.1**
dipatok pada devDependencies. Tidak memerlukan modul dari cache pribadi.

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec playwright install chromium
pnpm test:unit
pnpm lint
pnpm typecheck
```

`.npmrc` memblokir lifecycle script dependency. Browser dipasang secara eksplisit
oleh perintah Playwright di atas. Pada Linux CI gunakan
`pnpm exec playwright install --with-deps chromium`. Default tes memakai browser
Chromium milik Playwright; `UI_BROWSER_CHANNEL=chrome` hanya untuk memilih Chrome
yang sudah terpasang. Override modul `UI_PLAYWRIGHT_MODULE` / `UI_AXE_MODULE`
masih tersedia untuk diagnosis, tetapi tidak diperlukan pada kontrak normal.

## Integrasi dan browser dengan database disposable

Sediakan Docker Linux engine yang aktif dan Supabase CLI **3.6.0** di PATH.
Pada mesin yang menyimpan CLI terpisah, isi `LOCAL_SUPABASE_CLI` dengan path
binary yang dipasang dari rilis resmi. Runner tidak menginstal CLI sendiri.

```sh
pnpm test:integration
pnpm test:sql
pnpm test:quarantine
pnpm test:captcha
```

| Perintah | Cakupan |
| --- | --- |
| `test:unit` | Fungsi murni, validasi, error, concurrency contract dan guard runner |
| `test:integration` | Fresh production build/typecheck, 14 suite HTTP/CRUD/security/browser, beranda, outage/restart |
| `test:e2e` | Alias rehearsal integrasi yang sama; tidak perlu menjalankan keduanya |
| `test:sql` | Migrasi baru dan semua pgTAP pada mode strict + legacy grants |
| `test:quarantine` | Intent, immutable upload, retry, recovery, cleanup dan streaming maksimum |
| `test:captcha` | Auth lokal + dummy key resmi, widget/CSP/nonce dan callback/error/keyboard |
| `test:layout` | Geometri/axe form admin pada fixture tanpa Auth/CRUD |
| `test:all` | Unit → integration → SQL → quarantine → CAPTCHA secara serial |

Runner hanya membuat stack baru dengan nama acak dan data dummy. Ia tidak membaca
`.env.local`, menolak environment target hosted dan argumen remote, memeriksa
identitas container/port sebelum tindakan database, dan membersihkan hanya stack
milik run. Jangan mengarahkan fixture ke database development yang sudah dipakai.
Perintah ini tidak menjalankan Ship, deploy, push, atau migrasi hosted.

Runner rilis memilih blok port loopback bebas setelah probing. Untuk diagnosis
yang memerlukan port tetap, isi `GIBEI_TEST_PORT_BASE` dengan angka 10000–64000;
offset 0/1/2/3/4/5/9 dipakai untuk shadow/API/DB/studio/SMTP/app/pooler.
Blok yang terpakai atau dicadangkan Windows ditolak; konfigurasi jaringan OS
tidak diubah. Origin yang dipilih dikirim ke child test melalui
`GIBEI_RELEASE_API_URL` dan diverifikasi persis, termasuk host `127.0.0.1`.

Contoh PowerShell untuk binary yang memang sudah tersedia pada mesin ini:

```powershell
$env:LOCAL_SUPABASE_CLI = (Resolve-Path '.tools/supabase-cli-3.6.0/supabase.exe').Path
pnpm test:all
```

Runner SQL, quarantine dan CAPTCHA memakai port lokal masing-masing; jalankan
suite secara serial. CAPTCHA memakai koneksi ke verifier Cloudflare dengan
dummy key resmi, bukan key/akun produksi atau penyelesaian challenge manusia.
Jika koneksi provider tidak tersedia, hasilnya gagal, bukan di-skip.

## Build, aksesibilitas dan performa

Rehearsal integrasi membuat build produksi tanpa env hosted, dengan konfigurasi
PostCSS disalin eksplisit. Untuk build aplikasi development sendiri:

```sh
pnpm build
pnpm start
pnpm test:ui
pnpm test:metrics
```

Untuk menguji budget dari snapshot baru tanpa konfigurasi provider:

```sh
pnpm test:performance
```

Perintah ini menyalin source allowlist ke build disposable tanpa `.env.local`,
menghapus environment provider sebelum build, menjalankan build/TypeScript,
lalu regresi beranda dan metrics secara serial. Ia selalu memakai Chromium
Playwright yang dipatok repo, mengabaikan override channel/executable, dan
mempertahankan budget median minimal 90 pada tiga run Lighthouse. Hasil tahapan
ada di `artifacts/local-performance/run-*/`; raw metrics tetap pada
`artifacts/local-metrics/run-*/`. Server milik runner dihentikan pada akhir run,
termasuk ketika tes gagal. Docker dan akun/provider hosted tidak diperlukan.
Perintah ini dijalankan terpisah dari `test:all` agar pengukuran tidak bersamaan
dengan build atau suite browser lain.

`test:ui` membutuhkan server loopback aktif; `UI_BASE_URL` default
`http://127.0.0.1:3000`. Ia memeriksa responsive, anchor, keyboard/fokus,
reduced motion, reflow 200% dan axe. `test:metrics` menjalankan Pa11y HTMLCS pada
beranda/login dan tiga run Lighthouse mobile pada beranda. Laporan tersimpan
di subfolder run baru dalam `artifacts/local-metrics/`; budget median Performance
minimal 90. Sebutkan dataset lewat `UI_METRICS_DATASET` dan jangan menyamakan TBT
dengan INP. Default browser dipatok Playwright; `CHROME_PATH` dapat memilih
binary lain untuk perbandingan yang dilaporkan dengan versi dan benchmark index.
Jalankan benchmark terpisah setelah suite browser/build selesai. Runner metrics
menolak URL hosted; gunakan server loopback dari build disposable.

Catat konfigurasi **saat build** selain environment saat start. Next meng-inline
`NEXT_PUBLIC_*`, sehingga menghapus URL Supabase saat start tidak mengubah build
fixture menjadi build tanpa provider. Bedakan pengukuran provider sehat, provider
mati (menunggu fallback), dan tanpa konfigurasi provider. Laporan metrics juga
mencatat Speed Index, TTFB observasi dan warning Lighthouse; LCP simulasi saja
tidak cukup untuk menilai latensi yang dialami pengguna.

Pengujian NVDA/VoiceOver nyata, zoom browser, forced colors, dan keyboard
internal iframe CAPTCHA tetap perlu bukti manual dengan pasangan browser/AT
yang disebutkan. Otomatisasi tidak membuktikan kepatuhan seluruh WCAG.

Regresi beranda juga memeriksa preload kedua font lokal, satu download per font,
kesesuaian fingerprint dengan byte font, MIME, cache immutable/conditional 304,
serta memastikan cache font tidak diterapkan pada HTML dinamis. Regresi hash,
Back/reload, keyboard dan responsive tetap dijalankan dengan assertion semula.

## CI dan bukti

`.github/workflows/quality.yml` memasang versi tooling yang dipatok lalu
menjalankan lint, unit, audit dependency dan rehearsal lokal serial. Workflow
tidak memiliki secret hosted, write permission, atau job deployment.

Log/screenshot disimpan pada `artifacts/`; log provider dan file akun fixture
di `.tools/<run>/` bersifat privat dan diabaikan Git. Jangan unggah folder
`.tools`, raw credential, cookie, signed upload URL, atau backup sebagai artefak CI.
Kegagalan menghasilkan exit nonzero, tanpa retry otomatis atau assertion akses
yang dinonaktifkan. Setelah interupsi paksa, identifikasi stack run yang tepat
sebelum cleanup manual; jangan memakai prune atau penghapusan menyeluruh.
