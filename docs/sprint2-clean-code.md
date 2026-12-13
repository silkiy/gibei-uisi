# Sprint 2 — Coding Standard, Clean Code & Refactoring

**Repository:** https://github.com/silkiy/gibei-uisi
**Branch:** merged to `main`
**Base:** `main @ e87ac05d70893743d4a98d3e57074f630fc09911`, including merged PR #75
**PR Sprint 2:** [#83](https://github.com/silkiy/gibei-uisi/pull/83) (cleanup + measurements), [#84](https://github.com/silkiy/gibei-uisi/pull/84) (SiteHeader hooks) — both merged
**Scope:** small, behavior-preserving refactoring slices + honest Sprint 2 report; not a rewrite and not all five smells at full depth.

---

## A. Rencana

### 1. Coding standard yang dipakai tim

The existing repo conventions are adopted rather than inventing a separate style:

- **Next.js `16.4.6`, React `19.3.1`, TypeScript `5.9.3`, App Router.**
- TypeScript `strict`; no `any`; server components by default; client components only for interactivity.
- **ESLint + Next Core Web Vitals + Next TypeScript**, `eslint . --max-warnings 0`; no warnings.
- **pnpm `10.24.0`, Node.js `24.22.1`.**
- **PascalCase** components/types, **camelCase** variables/functions, **UPPER_SNAKE_CASE** named constants.
- Names explain purpose. Functions are small and do one task. No duplicated logic. No magic number where meaning matters.
- **Single quotes, semicolons, named exports, `@/*`.**
- Comments explain *why*, not what. No feature change mixed into refactoring. No test weakened.
- Checks: `pnpm lint`, `pnpm typecheck`, `pnpm build`, `node --test "tests/unit/*.test.ts"`, `pnpm test:ui`, `git diff --check`, secret scan.
- Windows uses repo `next dev/build --webpack`; don’t replace. `.env`, secrets, remote production, generated `next-env.d.ts`, logs, and test data are not changed.
- Formatting-only + formatter setup are not part of this slice. Prettier requires separate approval + a new baseline. `jscpd` + Lizard were run **ephemerally** for a separate before/after re-measure; no project dependency + no lockfile change.

Team items still needing confirmation: named owners, formatter, shared breakpoint source, complexity/coverage thresholds, reviewer, sprint duration, and which conflicts are approved.

### 2. Baseline awal

Recorded on `main`, then rerun baseline on `main @ e87ac05` before starting this branch. Baseline **18/18 unit passed**, `pnpm lint` passed, `pnpm typecheck` passed, `pnpm build` passed, `git diff --check` passed; checkout clean.

Environment at baseline + after:

```text
Node   v26.15.0 (project requests 24.22.1)
pnpm   10.24.0
Next   16.4.6
React  19.3.1
TS     5.9.3
```

Relevant starting inventory included `SiteHeader.tsx` (126 lines), `DivisionsSection.tsx` (88), `PublicationSection.tsx` (76), `MembersSection.tsx` (66), `EventsSection.tsx` (49), `AdminShell.tsx` (75). Line count is not a complexity measurement.

Baseline attempts that could not be measured:

- `jscpd`: project command not found at original baseline; no cloned-code percentage at that time. Separate supplemental baseline + re-measure below was later run ephemerally.
- `Lizard`: project command not found at original baseline; no cyclomatic complexity / NLOC numeric baseline at that time. Separate supplemental baseline + re-measure below was later run ephemerally.
- `pnpm test:ui`: `Cannot find package 'playwright'`; `@axe-core/playwright` unavailable.
- Coverage and Prettier checks: not run.
- **Carry-over `pnpm audit`:** Phase 1 recorded five pre-existing transitive advisories (`cross-spawn`, `minimatch`); not fixed in this refactoring.

### 3. Minimal 5 code smell + teknik

| # | Code smell | Bukti aktual | Teknik refactoring | Sprint 2 status |
|---|---|---|---|---|
| 1 | **Long Method** | `SiteHeader` first `useEffect`, original lines 24–73; `updateActiveSection` has scroll-spy + header + scheduling | **Extract Method**; then **Extract Hook**: `useScrollSpy`, `useHeaderOffset`, `scheduleUpdate`, `isAtPageBottom` | **Addressed:** effect in `useActiveSection`; `updateActiveSection` decomposed to **CCN 2 / 14 NLOC** (from 8 / 20) via `resolveActiveSectionId`, `readActivationLine`, `syncHeaderOffset` (`815d2fc`); file AvgCCN 3.2→2.0 |
| 2 | **Large Class / Large Component** | `SiteHeader` combines scroll-spy, header offset, responsive menu, dismissal, navigation, rendering | **Extract Class**; React **Extract Hook + Component**: `MainNavigation`, `MenuToggle`, `useScrollSpy`, `useHeaderOffset`, `useMenuDismissal`, `useResponsiveMenu` | **Addressed:** `MainNavigation` + `MenuToggle` (`b54d5f6`), `useMenuDismissal` (`40b2c03`), `useActiveSection` (`dddc2c7`); SiteHeader component CCN 5→1, length 117→38, file NLOC 127→37; full browser suite passed |
| 3 | **Duplicate Code** | `DivisionsSection`, `MembersSection`, `PublicationSection`, `EventsSection` repeat `<section>`, `.container`, `.section-heading`, title/eyebrow shell | **Extract Method** → **Extract Component**: `Section`, `SectionHeading` / `SectionShell` | **Addressed (shell + heading):** `Section` + `SectionHeading` extracted in commit `1727ebc`; markup, titles, layout preserved; `jscpd` numeric total unchanged because its remaining clones are elsewhere |
| 4 | **Magic Number** | `SiteHeader` `scrollPaddingTop + 2`, `scrollHeight - 2`, `min-width: 1200px`, `'beranda'`; `2` replaced in scroll checks | **Replace Magic Number with Constant**: `BOTTOM_SCROLL_TOLERANCE_PX`, `SCROLL_PADDING_TOLERANCE_PX`, `DESKTOP_NAV_MIN_WIDTH_PX`, `INITIAL_ACTIVE_SECTION_ID`; shared CSS breakpoint | **Addressed in TypeScript:** all four `SiteHeader` values named (`bbf0fce`); the `1200px` literal in `globals.css` and a shared CSS breakpoint remain pending |
| 5 | **Poor Naming + Primitive Obsession** | `current`, `frame`, `open`, `navigate`, `disposed`; `navigation` tuple `[id,label]`, `id`, `label` accessed positionally | **Rename** + **Introduce Parameter Object**: `currentSectionId`, `animationFrameId`, `isNavigationOpen`, `navigateToSection`, `isDisposed`, `NavigationItem` | **Addressed:** renames + `NavigationItem` in `0565dae`; no rendered output change |

**Additional verified smell, not counted among the minimum five:** `DivisionsSection` checks `division.title === 'Strategy'`, while `Division` has `highlight`. **Addressed:** **Replace Conditional with Field** in `16591b3`; `highlight` now drives `division-highlight`, preserving eight sections + one highlight + Strategy seed. No `events`, no `review`, no extra roles.

### 4. Division per anggota

Rencana pembagian untuk **lima anggota**; penugasan aktual tetap menunggu konfirmasi tim.

| Anggota | Tugas | Batas + verification |
|---|---|---|
| **Silki** | `SiteHeader` Extract Method + report/PR coordination + final review | Boundary test; test before + after; `lint`, typecheck, build; no rendered change; separate commit per slice |
| **Fadhil** | `SiteHeader` Extract Hook + Component; scroll-spy, header offset, menu dismissal, responsive menu + navigation | Keyboard, Escape, outside, blur, scroll/hash/resize, responsive 320px+, axe, screenshot; don’t take over Silki edits in same file without split |
| **Dina** | Shared `Section` + `SectionHeading`; optional `DivisionsSection.highlight` | Rendered markup + class + `id` + `aria` + title/layout no-change; `.division-card`, `.publication-card`, `.member-card`, `#kegiatan`, `#disclaimer`, actual `.event-card` baseline |
| **Aqil** | Magic Number sisa: `1200` + `'beranda'` + shared CSS breakpoint | Test before + after; scoped `lint`, typecheck, build; no behavior change |
| **Erika** | Poor Naming + `NavigationItem`, renames, `jscpd`, `Lizard`, re-measure vs baseline, report evidence | Re-measure vs baseline; `git diff`, `git status`, secret scan; `render` + test-data no-change; report progress + kendala + rencana sisa |

Setiap anggota menjalankan test sebelum + sesudah dan melakukan commit kecil per slice; tidak ada feature di PR refactoring. Bila anggota lebih sedikit, jangan memaksakan kelima smell.

### 5. Cara kerja per slice

```sh
git switch -c feature/sprint2-clean-code
pnpm install --frozen-lockfile

# test baseline + output saved
pnpm lint
pnpm typecheck
pnpm build
node --test "tests/unit/*.test.ts"

# one smell only:
# test first → one small refactoring → test again → full checks
# commit per file; no generated / secrets / test weakened
```

---

## B. Progress

### Completed + committed in this Sprint 2 slice

**Smell:** Long Method + Magic Number (partial), **not** Large Component / Duplicate Code / Poor Naming.
**Refactoring:** **Extract Method** `isAtPageBottom(scrollY, viewportHeight, scrollHeight, tolerance?)`; **Replace Magic Number with Constant** `BOTTOM_SCROLL_TOLERANCE_PX = 2`, `SCROLL_PADDING_TOLERANCE_PX = 2`; caller `SiteHeader` uses helper + named tolerance. Original `window.scrollY > 0`, section scan, `requestAnimationFrame`, `ResizeObserver`, rendered markup, output + behavior preserved. No public content change.

| File | Commit | Change |
|---|---|---|
| `tests/unit/is-at-page-bottom.test.ts` | [`2f9a551`](https://github.com/silkiy/gibei-uisi/commit/2f9a55177178bab54582c87864ab075b9160b0fb) `test: add page-bottom boundary checks` | Focused tests: named tolerances, `scrollHeight - 2`, boundary `-1`, full bottom, explicit tolerance, no scroll distance |
| `src/components/site/is-at-page-bottom.ts` | [`9ea2332`](https://github.com/silkiy/gibei-uisi/commit/9ea2332fd61fa0623b3f3634bfa00b788122366d) `refactor: extract page-bottom check` | New pure helper + named tolerances; no feature change |
| `src/components/site/SiteHeader.tsx` | [`a8b2592`](https://github.com/silkiy/gibei-uisi/commit/a8b2592c0e84c1396780e05a92c32e62d66dea8f) `refactor: name scroll-spy tolerances` | Replace hardcoded `+2`, `scrollHeight - 2`, use `isAtPageBottom`; same `scrollPaddingTop`, `scrollY`, `scrollHeight`, `innerHeight`, `scrollY > 0`, `current` logic |
| this `docs/sprint2-clean-code.md` | [`1d4f1d9`](https://github.com/silkiy/gibei-uisi/commit/1d4f1d9) `docs: record Sprint 2 clean-code progress` | Sprint2 rencana + progress + test output + blockers + remaining plan |

**Other repo baseline:** Phase1 PR #75 merged; its 17 per-file commits + merge `e87ac05`. This Sprint2 branch doesn’t repeat Phase1 work.

### Continuation commits

`refactor/sprint2-cleanup` was merged in PR #83 and `refactor/siteheader-hooks` in PR #84. The final decomposition is on local branch `refactor/decompose-active-section`.

| Commit | Change | Verification |
|---|---|---|
| `bbf0fce` `refactor: name SiteHeader breakpoint and initial section` | `DESKTOP_NAV_MIN_WIDTH_PX = 1200`; `INITIAL_ACTIVE_SECTION_ID = 'beranda'` | scoped ESLint, typecheck, unit tests |
| `0565dae` `refactor: rename SiteHeader state and navigation items` | `isNavigationOpen`, `animationFrameId`, `isDisposed`, `currentSectionId`, `navigateToSection`, `NavigationItem` | scoped ESLint, typecheck, unit tests |
| `1727ebc` `refactor: extract shared section shell and heading` | New `src/components/site/Section.tsx`; used by Divisi, Pengurus, Publikasi, Kegiatan | scoped ESLint, typecheck, `pnpm build`, unit tests |
| `16591b3` `refactor: use division highlight field` | `division.highlight` replaces `division.title === 'Strategy'` | scoped ESLint, unit tests |
| `b54d5f6` `refactor: extract header navigation components` | `HeaderNavigation.tsx` (`MainNavigation`, `MenuToggle`) + `navigation.ts` | scoped ESLint, typecheck, unit tests |
| `40b2c03` `refactor: extract menu dismissal hook` | `use-menu-dismissal.ts` | scoped ESLint, typecheck, unit tests |
| `dddc2c7` `refactor: extract active section hook` | `use-active-section.ts`; `SiteHeader` now only composes hooks + components | scoped ESLint, typecheck, unit tests, `pnpm build`, full browser suite |
| `815d2fc` `refactor: decompose active section update` | Pure `active-section.ts` resolver + local `readActivationLine` / `syncHeaderOffset`; 5 unit tests | unit 59/59, scoped ESLint, typecheck, `pnpm build`, full browser suite |

The `815d2fc` commit is local only; no GitHub commit/PR link exists until the branch is pushed and a PR is opened.

### Re-measure vs baseline

| Check | Before Sprint 2 slice | After refactoring | Result |
|---|---|---|---|
| Full unit | **18/18 passed** | **23/23 passed** | +5 focused tests; no original test removed/weakened |
| Focused `is-at-page-bottom` | helper not present; baseline expression verified in browser | **5/5 passed** | boundary + explicit tolerance + no-scroll cases |
| `pnpm lint` | passed | **passed for Sprint 2 slice**; current repo-wide recheck has four unrelated pre-existing warnings | Scoped ESLint on changed source + test currently passes; see **Kendala** for current full-repo result |
| `pnpm typecheck` | passed | **passed** | Next typegen + `tsc --noEmit` |
| `pnpm build` | passed | **passed** | Next 16 webpack production build |
| `git diff --check` | passed | **passed** | final check repeated after docs |
| Public rendering no-change | `.division-card=8`, `.publication-card=3`, `.event-card=0`, `#kegiatan figure=2`, `h1=1`, no console errors | same checks after + `#kontak`, `atBottom=true`, no console errors | **checked available DOM + runtime**; full screenshot visual + Playwright + axe not run |
| Scroll-spy behavior | scroll to bottom `aria-current=location`, `#kontak`, console `[]`, `atBottom=true` | scroll to bottom `aria-current=location`, `#kontak`, console `[]`, `atBottom=true` | same checked scenario |
| Lizard complexity | **measured** on clean `e87ac05` worktree + current source; output [before](sprint2-evidence/lizard-before.txt) | **re-measured** on current source; output [after](sprint2-evidence/lizard-after.txt); `SiteHeader` total line count rose 126→131 while bottom check moved out | **No complexity reduction claim**; see detailed before/after below |
| `jscpd` duplication | **measured** on clean `e87ac05` worktree; output [before](sprint2-evidence/jscpd-before.json) | **re-measured** on current source; output [after](sprint2-evidence/jscpd-after.json) | **No duplication reduction claim**; no clones found at selected scan/default thresholds before + after; see detailed before/after below |
| `pnpm test:ui` | blocked (no browser run on baseline) | **passed at `c829466`** | Full suite on Node 24.22.1 with ephemeral Playwright + axe outside the repo: 14 viewports, all interactions, axe 375/1440 zero violations, no console errors/external requests/bad responses; baseline “before” browser run still not executed |
| **Mutation check** | `isAtPageBottom` `>=` temporarily changed to `<` | **4 tests failed**, restored `>=`, focused **5/5 passed** | test can catch inverted comparison; no test left weakened |

### Test output evidence

**Before** (baseline):

```text
node --test "tests/unit/*.test.ts"
tests 18 / pass 18 / fail 0

npx pnpm lint        PASSED
npx pnpm typecheck   PASSED
npx pnpm build       PASSED
git diff --check     PASSED
```

**After** current refactoring:

```text
node --test "tests/unit/*.test.ts"
tests 23 / pass 23 / fail 0

npx pnpm lint        PASSED
npx pnpm typecheck   PASSED
npx pnpm build       PASSED
```

Focused:

```text
node --test tests/unit/is-at-page-bottom.test.ts
tests 5 / pass 5 / fail 0
```

Mutation check:

```text
return scrollY + viewportHeight >= scrollHeight - tolerance;
  → return scrollY + viewportHeight < scrollHeight - tolerance;
tests 4 failed / 1 passed
restored >=
tests 5 / pass 5 / fail 0
```

### Supplemental Lizard + jscpd before/after re-measure

**Run:** 2026-12-11.

**Before:** clean detached `git worktree` at `main @ e87ac05d70893743d4a98d3e57074f630fc09911`.

**After:** current source snapshot `65ca017c8726c09f697c11b1d6702d9d9ca62ce6`; only this report update was added afterward, no source-code change.

**Same scope + conditions:** `src`; **Lizard `1.26.1`**; **jscpd `5.4.3`**; same versions + options before/after. No project `package.json` / lockfile / configuration change. Tools were installed/run **ephemerally**; no remote/production action.

Core commands (output paths omitted here; raw outputs are linked above):

```sh
# before worktree + after repo
lizard src

pnpm dlx jscpd@5.4.3 src \
  --format 'tsx,typescript,javascript,jsx,css' \
  --reporters 'console,json'
```

On PowerShell, the comma-separated values must be quoted. Output was saved as UTF-8. The `jscpd` scan restricts formats to code + CSS; it does not scan `src/assets` license `.txt`, generated output, `node_modules`, or repo files outside `src`. Lizard uses its own recognized source discovery. No custom complexity/duplication threshold was added. Results therefore cover `src`, **not full-repo duplication**.

#### Lizard summary

| Metric | Before | After | Change | Interpretation |
|---|---:|---:|---:|---|
| Total NLOC | 1165 | 1180 | **+15** | No total NLOC reduction |
| Function count | 74 | 75 | **+1** | New `isAtPageBottom` helper; no original function removed |
| Avg.NLOC | 10.4 | 10.4 | 0 | No change |
| AvgCCN | 2.3 | 2.3 | 0 | No cyclomatic-complexity reduction |
| Avg.token | 46.3 | 46.1 | -0.2 | Small change; not a smell-specific proof |
| Warning count | 0 | 0 | 0 | No threshold exceeded before/after; no claim smells eliminated |
| Analyzed files | 28 | 29 | +1 | New `is-at-page-bottom.ts`; original files not removed |

**`SiteHeader` specifics:**

| Metric | Before | After | Change |
|---|---:|---:|---:|
| `SiteHeader.tsx` physical lines | 126 | 131 | +5 |
| `SiteHeader.tsx` Lizard NLOC | 112 | 117 | +5 |
| `SiteHeader` component NLOC | 27 | 27 | 0 |
| `SiteHeader` component CCN | 5 | 5 | 0 |
| `SiteHeader` component `length` | 109 | 113 | +4 |
| `updateActiveSection` NLOC | 16 | 20 | +4 |
| `updateActiveSection` CCN | 8 | 8 | **no reduction** |
| `updateActiveSection` `length` | 18 | 22 | +4 |
| `(anonymous)` scroll effect NLOC | 18 | 18 | 0 |
| `(anonymous)` scroll effect CCN | 2 | 2 | 0 |
| `(anonymous)` scroll effect `length` | 50 | 54 | +4 |
| New `isAtPageBottom` NLOC / CCN / PARAM / length | — | 8 / 2 / 4 / 8 | new helper |

Bottom-check logic moved to a pure helper and `BOTTOM_SCROLL_TOLERANCE_PX`, but **the full Long Method + Large Component extraction did not happen in this slice**; overall +15 NLOC + one function must not be presented as simplification. CCN at the reported `SiteHeader` / `updateActiveSection` locations was not reduced. No Lizard warning threshold was exceeded in either run, which does not prove behavior or design preservation; separate tests + rendered checks are required.

#### `jscpd` summary — `src`, code + CSS formats

| Metric | Before | After | Change |
|---|---:|---:|---:|
| Sources analyzed | 29 | 29 | 0 |
| Clones found | **0** | **0** | 0 |
| Duplicated lines | 0 | 0 | 0 |
| Duplicated tokens | 0 | 0 | 0 |
| Duplicated lines percentage | 0.00% | 0.00% | 0 |
| Duplicated tokens percentage | 0.00% | 0.00% | 0 |
| Total lines scanned | 1731 | 1736 | +5 |
| Total tokens scanned | 15109 | 15119 | +10 |

**No numeric duplicated-code reduction was shown.** A `jscpd` no-clones result at selected/default thresholds does not disprove **Duplicate Code** verified by inspection, especially repeated `<section>` / `.container` / `.section-heading` shells with different inner content; it means no clone met this scan’s format + threshold + scope rules. No `Section` / `SectionHeading` refactoring was performed in that slice; it was done later on the continuation branch below. A lower-threshold scan, narrower code scope, or full-repo scan would be a separate baseline + re-measure, not retroactive evidence.

### Continuation re-measure (24f0254 → 16591b3)

Run on 2026-12-13 on local branch `refactor/sprint2-cleanup`. **Before:** `main @ 24f0254` in a detached worktree. **After:** `16591b3`. Same `src` scope; Lizard `1.26.1`; jscpd `5.4.3`; same formats/options. Raw outputs: [Lizard before](sprint2-evidence/lizard-cleanup-before.txt), [Lizard after](sprint2-evidence/lizard-cleanup-after.txt), [jscpd before](sprint2-evidence/jscpd-cleanup-before.json), [jscpd after](sprint2-evidence/jscpd-cleanup-after.json).

| Metric | Before | After | Change |
|---|---:|---:|---:|
| Lizard total NLOC | 2313 | 2357 | **+44** |
| Lizard functions | 143 | 145 | +2 |
| Lizard Avg.NLOC | 12.0 | 11.9 | -0.1 |
| Lizard AvgCCN | 3.9 | 3.9 | 0 |
| Lizard warnings | 5 | 5 | 0; pre-existing admin asset functions |
| jscpd clones | 5 | 5 | 0 |
| jscpd duplicated lines | 58 | 58 | 0 |
| jscpd duplicated tokens | 430 | 430 | 0 |
| jscpd duplicated lines % | 1.91% | 1.88% | -0.03; denominator grew |
| jscpd sources | 36 | 37 | +1 (`Section.tsx`) |

**Honest interpretation:** the structural refactorings are committed, but Lizard/jscpd show **no numeric improvement**. The new `Section.tsx` adds NLOC/functions, and the remaining jscpd clones are pre-existing outside the extracted shell. Duplicate Code #3 is addressed by inspection (one shared shell), not proven by jscpd totals. Unit suite **54/54 passed** after; no test file was changed on this branch. Scoped ESLint passed on every changed file. `pnpm build` passed. `pnpm typecheck` passed when run alone; one parallel typecheck/build run raced over `.next/types` and is a tooling race, not a code failure.

### SiteHeader extraction re-measure (506c87d → dddc2c7)

Run on 2026-12-13 on `refactor/siteheader-hooks`. **Before:** `main @ 506c87d` (PR #83 merged) in a detached worktree. **After:** `dddc2c7`. Same `src` scope; Lizard `1.26.1`; jscpd `5.4.3`; same formats/options. Raw outputs: [Lizard before](sprint2-evidence/lizard-siteheader-before.txt), [Lizard after](sprint2-evidence/lizard-siteheader-after.txt), [jscpd before](sprint2-evidence/jscpd-siteheader-before.json), [jscpd after](sprint2-evidence/jscpd-siteheader-after.json), [browser after](sprint2-evidence/browser-siteheader-after.txt).

| Metric | Before | After | Change |
|---|---:|---:|---:|
| Lizard total NLOC | 2357 | 2424 | **+67** |
| Lizard functions | 145 | 149 | +4 |
| Lizard Avg.NLOC | 11.9 | 11.9 | 0 |
| Lizard AvgCCN | 3.9 | 3.8 | -0.1 |
| Lizard warnings | 5 | 5 | 0; pre-existing admin asset functions |
| `SiteHeader.tsx` NLOC | 127 | **37** | **-90** |
| `SiteHeader.tsx` functions | 17 | **4** | **-13** |
| `SiteHeader` component CCN | 5 | **1** | **-4** |
| `SiteHeader` component `length` | 117 | **38** | **-79** |
| `SiteHeader` component NLOC | 27 | 25 | -2 |
| jscpd clones | 5 | 5 | 0 |
| jscpd duplicated lines | 58 | 58 | 0 |
| jscpd duplicated tokens | 430 | 430 | 0 |
| jscpd duplicated lines % | 1.88% | 1.83% | -0.05; denominator grew |
| jscpd sources | 37 | 41 | +4 new modules |

**Honest interpretation:** Large Component is measurably addressed at the component level (`SiteHeader` CCN 5→1, length 117→38, file NLOC 127→37). Total `src` NLOC rose by 67 because the logic moved into four new modules with props/interfaces; total AvgCCN changed by -0.1 and jscpd totals are flat, so this is **not** a total-complexity or duplication reduction claim. The extracted `updateActiveSection` keeps its original CCN 8 / 20 NLOC, so Long Method is only relocated, not decomposed. Full browser suite passed at `dddc2c7` on Node 24.22.1.

### Active-section decomposition re-measure (f35fad0 → 815d2fc)

Run on 2026-12-13 on `refactor/decompose-active-section`. **Before:** `main @ f35fad0`. **After:** `815d2fc`. Lizard `1.26.1` on `src/components/site/use-active-section.ts`; raw outputs [before](sprint2-evidence/lizard-decompose-before.txt), [after](sprint2-evidence/lizard-decompose-after.txt), [browser after](sprint2-evidence/browser-active-section-after.txt).

| Metric | Before | After | Change |
|---|---:|---:|---:|
| `updateActiveSection` NLOC | 20 | 14 | **-6** |
| `updateActiveSection` CCN | 8 | **2** | **-6** |
| `updateActiveSection` length | 22 | 17 | -5 |
| `use-active-section.ts` AvgCCN | 3.2 | **2.0** | **-1.2** |
| `use-active-section.ts` Avg.NLOC | 10.3 | 7.7 | -2.6 |
| `use-active-section.ts` NLOC | 60 | 67 | +7 |
| `use-active-section.ts` functions | 6 | 9 | +3 |

New `resolveActiveSectionId` in `active-section.ts`: CCN 5, NLOC 13, 4 parameters. Unit suite **54 → 59 passed**; full browser suite passed. Honest interpretation: the update function’s CCN fell 8→2 and the file average fell 3.2→2.0, but file NLOC rose by 7 because the logic moved into named helpers.

### Kendala + rencana sisa sprint

**Blocked / not verified**

1. `pnpm test:ui` was blocked earlier; it now **passes** on the current branch. Playwright + `@axe-core/playwright` were installed ephemerally under a temp directory (no repo dependency or lockfile change) and the suite ran against `pnpm start` on Node 24.22.1. A browser run on the pre-refactor baseline was not executed, so “before” browser evidence remains absent.
2. `jscpd`, `Lizard` were run ephemerally before + after on `src`; no project dependency added. Results show **no numeric duplicate/complexity reduction**; see supplemental + continuation re-measure. Originally, project commands were unavailable; no tool output was fabricated. **Prettier + coverage** not installed/run. Adding permanent tooling requires permission + separate baseline.
3. Node version: unit 54/54, `pnpm typecheck`, `pnpm build`, and the full browser suite were re-run on required Node `v24.22.1` from `.tools/node-v24.22.1` and passed. Earlier `v26.15.0` / `v25.1.0` runs are historical.
4. **`.event-card` test baseline conflict:** resolved in main; the test now checks `#kegiatan figure == 2`, matching the component, and the full browser suite passes. No test was weakened.
5. No Supabase isolated DB / Supabase CLI / Docker verification in Sprint 2. No remote/production DB; no migration reset. Phase1 Supabase runtime + RLS checks remain pending. No secrets.
6. Member names are now filled in, but per-member PR split, formatter, and complexity thresholds still need a team decision.
7. **Current repo-wide `pnpm lint` is not green in this environment:** generated `.github/modernize/.runtime/agent-hooks/guardModernizeDelegation.mjs` has four `@typescript-eslint/no-unused-vars` warnings (`crypto`, `serializedToolInput`, `toolInput`, `payload`); `--max-warnings 0` fails. The file is **ignored generated runtime tooling**, not repository source + nothing in `.github` was changed; no fix was made. Scoped `pnpm exec eslint src/components/site/SiteHeader.tsx src/components/site/is-at-page-bottom.ts tests/unit/is-at-page-bottom.test.ts --max-warnings 0` **passed**. Full `pnpm exec eslint . --max-warnings 0 --ignore-pattern '.github/modernize/.runtime/**'` **passed** when generated runtime is excluded. The plain `pnpm lint` passed evidence above belongs to the Sprint 2 slice + clean generated-runtime conditions, not this currently failing repo-wide check.

**Remaining sprint**

- **Large Component** done: `MainNavigation`, `MenuToggle`, `useMenuDismissal`, `useActiveSection`; SiteHeader browser-verified. Long Method also decomposed: `updateActiveSection` CCN 8→2 (`815d2fc`).
- **Duplicate Code** shell + heading done in `1727ebc`; browser no-change proof passed in the later suite.
- **Poor Naming + `NavigationItem`** done in `0565dae`; peer review remains.
- **Magic Number** TypeScript side done in `bbf0fce`; shared CSS breakpoint (`1200px` in `globals.css`) still pending team decision.
- Optional `DivisionsSection.highlight` done in `16591b3`.
- Browser suite passed at `dddc2c7`; rerun it after any further source change. Repo-wide `pnpm lint` still fails only on generated runtime in this environment.
- Push `refactor/decompose-active-section` to `silkiy/gibei-uisi` and open a PR; fill **PR link**, owner names, kendala + sisa sprint; final code review + scope audit; human approval. No push/merge performed yet.

**Not touched intentionally:** public layout / titles / content / other sections / features; `renderSeed`, P2 assets, P3 section CRUD; `next-env.d.ts`; `.env`, `.env.local`, `.env.example`; old conflicting docs (`docs/rebuild-v2.md`, old PRD / plans, `tasks/*`); remote DB / production; no test data or logs changed.
