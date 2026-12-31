import assert from 'node:assert/strict';
import test from 'node:test';
import { ADMIN_SECTIONS, adminDocumentTitle } from '../../src/lib/admin/contracts.ts';

test('admin route titles identify the current menu and remain distinct', () => {
  const titles = ADMIN_SECTIONS.map((section) => adminDocumentTitle([section.id]));
  assert.equal(new Set(titles).size, ADMIN_SECTIONS.length);
  for (const [index, section] of ADMIN_SECTIONS.entries()) assert.equal(titles[index], `${section.label} | Admin GIBEI UISI`);
  assert.equal(adminDocumentTitle(), 'Ringkasan | Admin GIBEI UISI');
});

test('unknown or nested admin routes cannot become caller supplied page titles', () => {
  for (const route of [[], ['unknown'], ['riset', 'unknown'], ['<script>']]) {
    assert.equal(adminDocumentTitle(route), 'Halaman tidak ditemukan | Admin GIBEI UISI');
  }
});
