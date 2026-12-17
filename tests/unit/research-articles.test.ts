import test from 'node:test';
import assert from 'node:assert/strict';
import { parseContentInput, contentInputFromForm } from '../../src/lib/admin/editorial-validation.ts';

const input = { category: 'Kajian', date: '2026-12-17', title: 'Contoh artikel', description: 'Ringkasan',
  author: 'Tim', action_label: 'Unduh sumber', link_url: null, file_asset_id: null, cover_asset_id: null, status: 'draft', sort_order: 0 };

test('article body round-trips paragraphs and literal markup as text', () => {
  const body = 'Paragraf satu.\n\n<script>not executable</script>\nRasio < 10.';
  assert.equal(parseContentInput('riset', { ...input, article_body: body })?.article_body, body);
  assert.equal(parseContentInput('riset', { ...input, article_body: 'Satu.\r\n\r\nDua.' })?.article_body, 'Satu.\n\nDua.');
});
test('legacy, empty and whitespace bodies normalize to null', () => {
  for (const article_body of [undefined, null, '', ' \t\r\n ']) {
    assert.equal(parseContentInput('riset', { ...input, article_body })?.article_body, null);
  }
});
test('body rejects invalid types, control characters and more than 50000 characters', () => {
  for (const article_body of [42, {}, [], true, 'x\0y', 'x\u007fy', 'x'.repeat(50001)]) {
    assert.equal(parseContentInput('riset', { ...input, article_body }), null);
  }
  const bmp = '界'.repeat(50000), astral = '😀'.repeat(50000);
  assert.ok(parseContentInput('riset', { ...input, article_body: bmp })?.article_body === bmp, '50000 BMP characters round-trip');
  assert.ok(parseContentInput('riset', { ...input, article_body: astral })?.article_body === astral, '50000 astral characters round-trip');
});
test('body cannot be mass assigned to other content sections', () => {
  assert.equal(parseContentInput('pengurus', { name: 'Nama', role: 'Ketua', photo_asset_id: null, status: 'draft', sort_order: 0, article_body: 'x' }), null);
});
test('article form accepts body but rejects duplicate, file and internal fields', () => {
  const form = () => { const value = new FormData(); for (const [key, item] of Object.entries(input)) value.set(key, item === null ? '' : String(item)); value.set('article_body', 'Satu.\n\nDua.'); return value; };
  assert.equal(contentInputFromForm('riset', form())?.article_body, 'Satu.\n\nDua.');
  const duplicate = form(); duplicate.append('article_body', 'overwrite');
  assert.equal(contentInputFromForm('riset', duplicate), null);
  const file = form(); file.set('article_body', new File(['x'], 'body.txt'));
  assert.equal(contentInputFromForm('riset', file), null);
  const owner = form(); owner.set('owner_admin_id', 'x');
  assert.equal(contentInputFromForm('riset', owner), null);
});
