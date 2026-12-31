import assert from 'node:assert/strict';
import test from 'node:test';
import { parseIntentInput, readIntentJson, readUploadBytes } from '../../src/lib/admin/upload-intent-input.ts';

const valid = () => ({ requestKey: '00000000-0000-4000-8000-000000000001', kind: 'image',
  name: 'test.png', mime: 'image/png', size: 67, alt: 'Test alt' });
test('intent binds a client request key and accepts only bounded editable upload fields', () => {
  assert.deepEqual(parseIntentInput(valid()), { ...valid(), assetId: null, caption: null, title: null });
  for (const bad of [{ ...valid(), owner: 'admin' }, { ...valid(), size: 0 },
    { ...valid(), size: 5242881 }, { ...valid(), name: '../test.png' },
    { ...valid(), requestKey: 'not-a-uuid' }, { ...valid(), assetId: 'bad' },
    { ...valid(), alt: '' }, { ...valid(), mime: 'text/html' }]) {
    assert.throws(() => parseIntentInput(bad));
  }
});
test('small JSON rejects wrong media type and actual oversize irrespective of declared length', async () => {
  await assert.rejects(readIntentJson(new Request('http://127.0.0.1', { method: 'POST', body: '{}' })));
  await assert.rejects(readIntentJson(new Request('http://127.0.0.1', { method: 'POST',
    headers: { 'content-type': 'application/json', 'content-length': '1' }, body: 'x'.repeat(16385) })));
  assert.deepEqual(await readIntentJson(new Request('http://127.0.0.1', { method: 'POST',
    headers: { 'content-type': 'application/json' }, body: JSON.stringify(valid()) })), valid());
});
test('quarantine reads bound actual bytes and cancel overflow streams', async () => {
  assert.deepEqual(await readUploadBytes(new Response(new Uint8Array([1, 2])), 2), new Uint8Array([1, 2]));
  await assert.rejects(readUploadBytes(new Response(new Uint8Array([1, 2, 3]),
    { headers: { 'content-length': '1' } }), 2));
  await assert.rejects(readUploadBytes(new Response(null), 2));
  await assert.rejects(readUploadBytes(new Response('bad', { status: 403 }), 10));
});
