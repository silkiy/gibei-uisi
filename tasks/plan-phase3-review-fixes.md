# Phase 3 review fixes

Scope: three reproduced P2 findings on merged main `069baa2`, plus the two
vulnerable semver resolutions in the ESLint toolchain. Preserve user work.
No remote writes, `.env.local` edits, auth/RLS changes or Phase 4 features.

1. [x] Add failing real-browser regressions for failed-form preservation,
   delayed asset completion and maximum-length unbroken public text.
2. [x] Preserve failed create/edit inputs, status/order/highlight and asset
   choices; reset a new form only after applied success. Retain Server Actions,
   browser validation, pending state and existing authorization.
3. [x] Ignore stale upload/delete callbacks after the user changes or detaches
   the asset, changes upload kind, or leaves the editor. Do not pretend to cancel
   a Storage mutation that has already committed.
4. [x] Wrap long dynamic text within the four editorial sections without
   changing markup or the normal seeded layout.
5. [x] Update only compatible semver lockfile resolutions, install frozen with
   scripts disabled, and verify audit.
6. [x] Re-run unit, SQL, integration, production browser/CSRF/public regression,
   lint/typecheck/build/audit; document actual evidence and remaining human review.

Each implementation increment stays within five implementation/test files.
No push or merge. Any separately requested commits remain one file per commit.

## Sources

- Installed Next 16.4.6 `dist/docs/01-app/02-guides/forms.md`.
- React official form docs: https://react.dev/reference/react-dom/components/form
  (preserve values using manual onSubmit + startTransition; reset on success).
- semver advisory GHSA-rfgr-cjwv-66j6: compatible patches 6.3.2 and 7.8.6.
