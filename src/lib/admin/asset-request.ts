import { MIMEType } from 'node:util';
import { AssetValidationError, MAX_ASSET_SIZE_BYTES, assertOnlyFormDataKeys } from './asset-validation.ts';

// File limit plus bounded multipart headers and metadata. Never trust Content-Length alone.
export const MAX_ASSET_REQUEST_BYTES = Math.max(...Object.values(MAX_ASSET_SIZE_BYTES)) + 64 * 1024;

export async function readAssetFormData(request: Request, allowedKeys: readonly string[]): Promise<FormData> {
  const declaredLength = request.headers.get('content-length');
  if (declaredLength !== null) {
    if (!/^\d+$/.test(declaredLength)) throw new AssetValidationError('Invalid request body.');
    if (Number(declaredLength) > MAX_ASSET_REQUEST_BYTES) throw new AssetValidationError('File exceeds the size limit.');
  }

  const contentType = request.headers.get('content-type') ?? '';
  let mime: MIMEType;
  try {
    mime = new MIMEType(contentType);
  } catch {
    throw new AssetValidationError('Invalid request body.');
  }
  const boundary = mime.params.get('boundary');
  if (
    mime.essence !== 'multipart/form-data' ||
    !boundary || !/^[a-zA-Z0-9'()+_,./:=? -]{1,70}$/.test(boundary) || boundary.endsWith(' ')
  ) {
    throw new AssetValidationError('Invalid request body.');
  }
  if (!request.body) throw new AssetValidationError('Invalid request body.');

  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_ASSET_REQUEST_BYTES) throw new AssetValidationError('File exceeds the size limit.');
      chunks.push(Uint8Array.from(value));
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (declaredLength !== null && Number(declaredLength) !== size) throw new AssetValidationError('Invalid request body.');

  // Parsing still buffers a bounded payload, but an unbounded/chunked request is stopped before parsing.
  const data = await new Response(new Blob(chunks), { headers: { 'content-type': contentType } }).formData();
  assertOnlyFormDataKeys(data, allowedKeys);
  return data;
}
