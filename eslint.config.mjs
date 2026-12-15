import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  // Generated agent runtime is not application source; keep src/ and tests/ fully linted.
  globalIgnores(['.next/**', '.next-test/**', 'test-results/**', 'playwright-report/**', 'out/**', 'dist/**', '.tools/**', '.pnpm-store/**', '.github/modernize/.runtime/**', 'storage/**', 'media/**', '.obsidian/**', 'artifacts/**', 'next-env.d.ts']),
]);
