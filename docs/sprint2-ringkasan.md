# Ringkasan Laporan Sprint 2

**Sprint 2 — Coding Standard, Clean Code & Refactoring**

**Repository:** [gibei-uisi](https://github.com/silkiy/gibei-uisi) · **Base:** `main @ e87ac05` (termasuk PR #75) · **PR Sprint 2:** [#83](https://github.com/silkiy/gibei-uisi/pull/83) dan [#84](https://github.com/silkiy/gibei-uisi/pull/84) sudah merged; PR dekomposisi akhir menyusul.

**Anggota (5):** Silki, Fadhil, Dina, Aqil, Erika.

Laporan lengkap, output tools, dan semua commit ada di [`docs/sprint2-clean-code.md`](sprint2-clean-code.md).

---

## A. Rencana

### 1. Coding standard

Standar mengikuti konvensi repo, bukan aturan baru: Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3 strict, App Router, ESLint + Next Core Web Vitals + Next TypeScript (`eslint . --max-warnings 0`), pnpm 10.24.0, Node 24.22.1. Penamaan PascalCase untuk komponen/tipe, camelCase untuk variabel/fungsi, UPPER_SNAKE_CASE untuk konstanta; single quotes, semicolons, named exports, alias `@/*`. Komentar menjelaskan “mengapa”. Tidak ada perubahan fitur di dalam refactoring dan tidak ada test yang dilemahkan.

Pemeriksaan: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `node --test "tests/unit/*.test.ts"`, `pnpm test:ui`, `git diff --check`, secret scan.

### 2. Baseline awal

Baseline pada `main @ e87ac05`: **18/18 unit passed**; `pnpm lint`, `pnpm typecheck`, `pnpm build`, dan `git diff --check` passed. Environment saat baseline: Node v26.15.0 (repo meminta 24.22.1), pnpm 10.24.0, Next 16.4.6, React 19.3.1, TypeScript 5.9.3.

Baseline tools yang semula tidak tersedia: `jscpd` dan `Lizard` belum terpasang; `pnpm test:ui` gagal karena `playwright` dan `@axe-core/playwright` tidak tersedia. Lizard dan jscpd kemudian dijalankan secara ephemeral (tanpa menambah dependency proyek) dengan output tersimpan di `docs/sprint2-evidence/`.

### 3. Minimal 5 code smell + teknik

| # | Code smell | Teknik refactoring | Status |
|---|---|---|---|
| 1 | **Long Method** (`SiteHeader` effect) | Extract Method → Extract Hook | **Selesai:** effect dipindah ke `useActiveSection`; `updateActiveSection` CCN 8→2 dengan 5 unit test baru (`815d2fc`) |
| 2 | **Large Class / Component** (`SiteHeader`) | Extract Class → Extract Hook + Component | **Selesai** (`b54d5f6`, `40b2c03`, `dddc2c7`); komponen CCN 5→1, length 117→38; browser suite passed |
| 3 | **Duplicate Code** (shell section) | Extract Component | **Selesai untuk shell + heading** (`1727ebc`) |
| 4 | **Magic Number** (`+2`, `-2`, `1200`, `'beranda'`) | Replace Magic Number with Constant | **Selesai di TypeScript** (`bbf0fce`); breakpoint CSS masih literal |
| 5 | **Poor Naming + Primitive Obsession** | Rename + Introduce Parameter Object | **Selesai** (`0565dae`) |

Smell tambahan yang terverifikasi: `DivisionsSection` memakai `division.title === 'Strategy'` padahal ada field `highlight`. Sudah diperbaiki dengan **Replace Conditional with Field** (`16591b3`), tetap menghasilkan delapan kartu divisi dan satu `division-highlight`.

### 4. Pembagian tugas

| Anggota | Fokus |
|---|---|
| **Silki** | Long Method `SiteHeader`, koordinasi repo/PR, review akhir |
| **Fadhil** | Large Component `SiteHeader` (hook + komponen) |
| **Dina** | Shared `Section`/`SectionHeading`, optional `highlight` |
| **Aqil** | Magic Number sisa + shared CSS breakpoint |
| **Erika** | Poor Naming + `NavigationItem`, re-measure Lizard/jscpd, evidence laporan |

Pembagian ini rencana; penugasan aktual menunggu konfirmasi tim.

---

## B. Progress

### Refactoring selesai

| Commit | Perubahan |
|---|---|
| `2f9a551`, `9ea2332`, `a8b2592` | Test batas `isAtPageBottom`; helper + konstanta toleransi; `SiteHeader` memakai helper |
| `bbf0fce` | `DESKTOP_NAV_MIN_WIDTH_PX`, `INITIAL_ACTIVE_SECTION_ID` |
| `0565dae` | `isNavigationOpen`, `animationFrameId`, `isDisposed`, `currentSectionId`, `navigateToSection`, `NavigationItem` |
| `1727ebc` | `Section` + `SectionHeading` dipakai empat section landing page |
| `16591b3` | `division.highlight` menggantikan pengecekan judul |
| `b54d5f6` | `MainNavigation` + `MenuToggle` + modul `navigation` |
| `40b2c03` | Hook `useMenuDismissal` |
| `dddc2c7` | Hook `useActiveSection`; `SiteHeader` menjadi komposisi hook + komponen |
| `815d2fc` | Dekomposisi `updateActiveSection` → `resolveActiveSectionId` + `readActivationLine` + `syncHeaderOffset`; 5 unit test |

Commit `815d2fc` masih lokal dan belum di-push; tautan PR belum ada.

### Hasil ukur ulang

| Pemeriksaan | Baseline | Setelah |
|---|---|---|
| Unit test | 18/18 (commit baseline) | **54/54** saat ini; suite bertambah karena pekerjaan admin dashboard yang di-merge, bukan karena Sprint 2 |
| Focused `is-at-page-bottom` | ekspresi lama diverifikasi di browser | **5/5 passed** |
| Mutation check | `>=` diubah `<` | **4 test gagal**, lalu dipulihkan; 5/5 passed |
| `pnpm build` | passed | **passed** |
| `pnpm typecheck` | passed | **passed** (dijalankan sendiri) |
| Scoped ESLint file berubah | passed | **passed** |
| Repo-wide `pnpm lint` | passed | **gagal di environment ini** karena 4 warning generated `.github/modernize/.runtime`; bukan source repo |
| Lizard (kontinuasi `24f0254 → 16591b3`) | NLOC 2313, AvgCCN 3.9, 5 warning | NLOC **2357**, AvgCCN **3.9**, 5 warning → **tidak ada pengurangan total** |
| Lizard `SiteHeader` (`506c87d → dddc2c7`) | file NLOC 127, komponen CCN 5, length 117 | file NLOC **37**, komponen CCN **1**, length **38** → **komponen membaik**; total `src` NLOC +67 |
| Lizard `updateActiveSection` (`f35fad0 → 815d2fc`) | CCN 8, NLOC 20; file AvgCCN 3.2 | CCN **2**, NLOC **14**; file AvgCCN **2.0** → **membaik**; file NLOC 60→67 |
| jscpd (kontinuasi) | 5 clone, 58 baris duplikat | **5 clone, 58 baris duplikat** → **tidak ada pengurangan** |
| `pnpm test:ui` | blocked | **passed** pada Node 24.22.1: 14 viewport, interaksi keyboard/responsive, axe 375/1440 tanpa violation, tanpa console error; Playwright/axe dipasang ephemeral di luar repo |

Lizard menunjukkan perbaikan pada level `SiteHeader` (CCN 5→1, length 117→38) tetapi tidak pada total `src` (NLOC +67 akibat modul baru). jscpd tidak berubah. Duplicate Code #3 diperbaiki secara struktural (satu shell dipakai bersama), bukan dibuktikan lewat total jscpd.

### Kendala

1. `pnpm test:ui` kini **lolos** pada branch ini (Playwright/axe ephemeral di luar repo, server `pnpm start`). Bukti keyboard, responsive, dan axe tersedia; screenshot visual regression masih belum. Baseline browser “sebelum” belum dijalankan.
2. Node 24.22.1 dari `.tools/node-v24.22.1`: unit 54/54, typecheck, build, dan browser suite sudah dijalankan ulang dan passed.
3. Konflik baseline `.event-card`: sudah dibereskan di main; test sekarang memeriksa `#kegiatan figure` dan browser suite passed.
4. Belum ada verifikasi Supabase isolated/RLS pada Sprint 2.
5. Generated runtime `.github/modernize/.runtime` membuat `pnpm lint` gagal; file itu bukan source dan tidak diubah.
6. Perlu keputusan tim untuk split PR per anggota, formatter, dan threshold.

### Rencana sisa sprint

- Large Component + Long Method `SiteHeader` selesai (`updateActiveSection` CCN 8→2) dan sudah diverifikasi browser suite.
- No-change `Section`/`SectionHeading` sudah tercakup browser suite.
- Putuskan shared CSS breakpoint untuk `1200px`.
- Push `refactor/decompose-active-section` ke `silkiy/gibei-uisi`, buka PR, isi tautan PR, lalu review akhir + persetujuan manusia.
