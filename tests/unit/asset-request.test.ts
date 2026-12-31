import test from 'node:test';
import assert from 'node:assert/strict';
import { readAssetFormData, MAX_ASSET_REQUEST_BYTES } from '../../src/lib/admin/asset-request.ts';
import { ASSET_UPLOAD_FORM_KEYS, AssetValidationError } from '../../src/lib/admin/asset-validation.ts';

function rawRequest(body: BodyInit, headers: Record<string, string>) {
  return new Request('http://127.0.0.1/api/admin/assets', { method: 'POST', body, headers });
}

test('bounded parser accepts valid multipart with quoted boundary and exact declared length', async () => {
  const body = '--valid-boundary\r\nContent-Disposition: form-data; name="alt"\r\n\r\nFoto\r\n--valid-boundary--\r\n';
  const request = rawRequest(body, {
    'content-type': 'multipart/form-data; boundary="valid-boundary"',
    'content-length': String(new TextEncoder().encode(body).length),
  });
  const data = await readAssetFormData(request, ASSET_UPLOAD_FORM_KEYS);
  assert.equal(data.get('alt'), 'Foto');
});

test('bounded parser rejects invalid length, missing/invalid boundary, and wrong media type before reading', async () => {
  for (const headers of [
    { 'content-type': 'multipart/form-data; boundary=x', 'content-length': '-1' },
    { 'content-type': 'multipart/form-data; boundary=x', 'content-length': '1.5' },
    { 'content-type': 'multipart/form-data; boundary=x', 'content-length': String(MAX_ASSET_REQUEST_BYTES + 1) },
    { 'content-type': 'multipart/form-data' },
    { 'content-type': 'multipart/form-data; boundary=""' },
    { 'content-type': `multipart/form-data; boundary=${'x'.repeat(71)}` },
    { 'content-type': 'multipart/form-data; boundary="x "' },
    { 'content-type': 'text/plain; boundary=x' },
  ]) {
    const request = rawRequest('not multipart', headers);
    await assert.rejects(readAssetFormData(request, ASSET_UPLOAD_FORM_KEYS), AssetValidationError);
    assert.equal(request.bodyUsed, false);
  }
});

test('bounded parser rejects truncated, mismatched length, unknown and duplicate multipart fields', async () => {
  for (const field of ['unknown', 'alt']) {
    const data = new FormData();
    data.set('alt', 'Foto');
    data.append(field, 'extra');
    const request = new Request('http://127.0.0.1', { method: 'POST', body: data });
    await assert.rejects(readAssetFormData(request, ASSET_UPLOAD_FORM_KEYS), AssetValidationError);
  }
  const data = new FormData();
  data.set('alt', 'Foto');
  const mismatch = new Request('http://127.0.0.1', { method: 'POST', body: data, headers: { 'content-length': '1' } });
  await assert.rejects(readAssetFormData(mismatch, ASSET_UPLOAD_FORM_KEYS), /Invalid request body/);
  const truncated = rawRequest('--x\r\nContent-Disposition: form-data; name="alt"\r\n\r\nFoto', {
    'content-type': 'multipart/form-data; boundary=x',
  });
  await assert.rejects(readAssetFormData(truncated, ASSET_UPLOAD_FORM_KEYS));
});

test('admin denial precedes consuming any request body', async () => {
  const { handleAssetUpload, handleAssetReplace } = await import('../../src/lib/admin/legacy-asset-upload.ts');
  const dependencies = {
    async createSupabaseServerClient(): Promise<never> { throw new Error('denied'); },
    async requireAdmin(): Promise<never> { throw new Error('denied'); },
    revalidatePath() { assert.fail('must not revalidate'); },
  };
  for (const replace of [false, true]) {
    const request = rawRequest('body must remain unread', { 'content-type': 'multipart/form-data; boundary=x' });
    const response = replace
      ? await handleAssetReplace(request, '00000000-0000-0000-0000-000000000123', dependencies)
      : await handleAssetUpload(request, dependencies);
    assert.equal(response.status, 403);
    assert.equal(request.bodyUsed, false);
  }
});

test('Next proxy buffer covers the approved multipart limit without allowing an unbounded buffer', async () => {
  const configUrl = new URL('../../next.config.mjs', import.meta.url).href;
  const { default: config } = await import(configUrl) as {
    default: { experimental: { proxyClientMaxBodySize?: number } };
  };
  const limit = config.experimental.proxyClientMaxBodySize;
  assert.ok(typeof limit === 'number', 'Next defaults to only 10 MB when not configured');
  assert.ok(limit >= MAX_ASSET_REQUEST_BYTES, 'must not truncate an approved 20 MiB upload');
  assert.ok(limit <= MAX_ASSET_REQUEST_BYTES + 1024 * 1024, 'keep the framework buffer conservative');
});

test('Next preserves the original request authority for strict same-origin checks', async () => {
  const configUrl = new URL('../../next.config.mjs', import.meta.url).href;
  const { default: config } = await import(configUrl) as { default: { skipProxyUrlNormalize?: boolean } };
  assert.equal(config.skipProxyUrlNormalize, true);
});
