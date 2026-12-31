---
name: GIBEI UISI v2
description: Sistem visual implementasi Next.js publik dan admin saat ini.
colors:
  primary: "#006194"
  primary-hover: "#004f7b"
  primary-soft: "#f0f7ff"
  ink: "#0f172a"
  text: "#475569"
  muted: "#64748b"
  line: "#e7edf4"
  surface: "#f8fafc"
  white: "#ffffff"
  success: "#047857"
typography:
  display:
    fontFamily: "Plus Jakarta Sans, Arial, sans-serif"
    fontSize: "52px"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-1.3px"
  headline:
    fontFamily: "Plus Jakarta Sans, Arial, sans-serif"
    fontSize: "clamp(27px, 3.2vw, 36px)"
    fontWeight: 750
    lineHeight: 1.3
  body:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "16px"
    lineHeight: 1.65
  label:
    fontFamily: "Inter, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 700
    letterSpacing: "1.6px"
rounded:
  field: "8px"
  button: "12px"
  card: "16px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.white}"
    rounded: "{rounded.button}"
    padding: "12px 22px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.white}"
    textColor: "#334155"
    rounded: "{rounded.button}"
    padding: "12px 22px"
---

# GIBEI UISI v2

## Overview

Dokumen ini mencatat implementasi v2 yang sudah ada, bukan arah redesign baru.
Sumber utama: `../../src/app/globals.css`, `../../src/components/home/HeroSection.tsx`,
`../../src/components/admin/admin.css` dan `../../src/app/admin/login/login.module.css`.
Dokumen T009/Payload v1 disimpan sebagai histori di [arsip v1](../../.impeccable/design-full.md).

## Colors

Publik memakai biru primary, ink gelap, permukaan putih dan garis tipis.
Admin/login memakai primary yang sama dengan ink `#152e40`, latar `#f3f6f8`
dan border `#dbe4eb`. Warna status disertai teks; warna tidak menjadi satu-satunya
petunjuk error atau keberhasilan. Nilai frontmatter mengikuti source CSS.

## Typography

Inter untuk isi/kontrol; Plus Jakarta Sans untuk heading dan identitas.
Font variable lokal dan lisensi OFL berada di `../../public/fonts/`. Preload dan
fingerprint mengikuti `../../src/content/site-fonts.mjs`; file font dan fallback
dipertahankan saat optimasi performa. Hero memakai 32px di mobile, 44px mulai
640px dan 52px mulai 1024px. Body 16px/1.65; eyebrow 12px uppercase.

## Layout

Container umum maksimum 1240px; gutter 20px per sisi di mobile dan 32px mulai
640px. Hero maksimum 1280px dan dua kolom mulai 1024px. Navigasi desktop mulai
1200px; di bawahnya menu disclosure. Header dasar 81px termasuk border; offset
anchor mengikuti tinggi aktual. Section utama mengisi area layar di bawah
header dan tetap dapat bertambah mengikuti konten. Grid card menyesuaikan lebar.

## Elevation & Depth

Permukaan dibedakan oleh border, tint dan shadow ringan. Hero memakai panel
bersudut besar serta latar blur dekoratif yang tidak masuk accessibility tree.
Admin mengutamakan border, jarak antarkontrol dan status yang terbaca.

## Shapes

Kontrol publik memakai radius 12px; input dan tombol admin/login 8px; panel
admin/login 12px. Card publik umum 16px dan panel Hero 24px. Jangan menerapkan
aturan radius v1 yang datar pada v2.

## Components

- Buttons: min-height publik 48px, admin minimal 44px; hover primary memakai
  primary-hover. Disabled CTA tetap berlabel keadaan, tanpa tujuan palsu.
- Cards: konten, judul dan CTA terkelompok; foto mempertahankan rasio asal.
- Inputs: label eksplisit, tinggi login 48px, error/status memakai teks.
- Navigation: skip link, disclosure dengan aria-expanded, Escape mengembalikan
  fokus, anchor memberi fokus section dan clearance di bawah header sticky.
- Focus: outline publik 3px primary dengan offset 5px; login 3px `#007bb5`
  dengan offset 4px. Reduced motion menonaktifkan smooth scroll/transisi.

## Do's and Don'ts

- Do pertahankan identitas v2 dan token source saat refinement.
- Do uji keyboard, responsive dan aksesibilitas setelah perubahan tampilan.
- Don't menganggap data contoh, kontak sementara atau hasil lab sebagai fakta
  organisasi maupun bukti hosted siap dirilis.
- Don't mengubah gaya menjadi v1 hanya karena membaca arsip T009.
