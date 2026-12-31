# Triase lima alert PostgreSQL GitGuardian

## Kesimpulan

Kelima alert pada email 31 Desember 2026 untuk `silkiy/gibei-uisi`
diklasifikasikan sebagai **false positive** setelah mencocokkan rincian insiden
GitGuardian dengan blob Git pada commit asal. Detector membaca nama variabel
environment PostgreSQL sebagai nilai kredensial. Kesimpulan ini terbatas pada
lima insiden berikut, bukan pernyataan bahwa seluruh riwayat repositori bebas
dari semua jenis secret.

| Insiden GitGuardian | Commit | File | Username yang dibaca detector |
| --- | --- | --- | --- |
| [45439187](https://dashboard.gitguardian.com/workspace/463470/incidents/45439187) | `9adea4a` | `scripts/backup-hosted.mjs` | `PGPASSWORD` |
| [45439188](https://dashboard.gitguardian.com/workspace/463470/incidents/45439188) | `9adea4a` | `scripts/backup-hosted.mjs` | `PGPASSWORD` |
| [45439189](https://dashboard.gitguardian.com/workspace/463470/incidents/45439189) | `9adea4a` | `scripts/backup-hosted.mjs` | `PGPASSWORD` |
| [45439190](https://dashboard.gitguardian.com/workspace/463470/incidents/45439190) | `9adea4a` | `scripts/backup-hosted.mjs` | `PGPASSWORD` |
| [45439191](https://dashboard.gitguardian.com/workspace/463470/incidents/45439191) | `76651e0` | `scripts/apply-reviewed-hosted.mjs` | `PGPASSWORD` |

Pada insiden 45439187, 45439188, dan 45439191, kolom password detector juga
terbaca sebagai `PGDATABASE`. Kedua token tersebut adalah nama variabel dalam
daftar environment yang diteruskan ke container, bukan nilai username/password.

## Bukti dari kode

- Kedua blob commit membaca konfigurasi operator dari file lokal
  `.tools/deployment-operator.env`; direktori `.tools/` diabaikan Git.
- `PGPASSWORD` diisi dari `decodeURIComponent(database.password)` pada backup,
  dan `decodeURIComponent(url.password)` pada migrasi. Tidak ada password literal
  yang ditugaskan ke `PGPASSWORD` pada kedua file.
- Daftar `pgEnv` memuat string `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`,
  `PGDATABASE`, dan opsi TLS. String itu adalah nama variabel untuk argumen
  Docker `--env`; nilainya diberikan melalui environment proses anak.
- Pemeriksaan kedua blob tidak menemukan URI PostgreSQL literal, termasuk URI
  yang memuat userinfo/password.
- Isi kedua file pada working tree sama dengan blob commit terkait setelah
  normalisasi LF/CRLF.

File environment operator tidak dibuka dalam triase ini. Tidak ada percobaan
login database, rotasi kredensial, backup hosted, atau migrasi hosted yang
dijalankan. Status validity yang terlihat di GitGuardian adalah `Failed to
check`; status itu tidak digunakan sebagai bukti bahwa kredensial valid.

## Verifikasi lokal

Node.js 24.22.1 menjalankan pengujian berikut dengan hasil **8/8 lulus**:

```powershell
& '.tools/node-v24.22.1/node.exe' --test tests/unit/hosted-backup-runner.test.ts tests/unit/hosted-migrations-runner.test.ts
```

Pengujian memastikan runner menolak pemanggilan tanpa opt-in/target/bukti
restore yang diperlukan sebelum membaca kredensial, serta menjaga pembungkus
transaksi dan jurnal migrasi. Pengujian ini tidak membuka koneksi hosted.
Tidak ada perubahan pada kode aplikasi atau runner untuk menyamarkan deteksi.

## Tindak lanjut

Setelah pengguna menyetujui penandaan tepat lima insiden tersebut, kelimanya
ditandai `Ignore` dengan alasan **This is not a secret (false positive)**.
Status akhir **Ignored — Not a secret (false positive)** telah diverifikasi
untuk setiap ID pada tabel melalui daftar insiden GitGuardian. Insiden lain
tidak dipilih atau diubah. Tidak ada pengecualian detector, file, atau
repositori yang ditambahkan; pemindaian repositori tetap aktif.

Tidak ditemukan dasar rotasi database atau penulisan ulang riwayat Git dari
lima alert ini. Ship/Deploy tetap **HOLD**.
