import type { AssetKind } from './contracts.ts';
import { AssetValidationError, MAX_ASSET_SIZE_BYTES, validateAssetKind, validateAssetMetadata, validateOriginalName } from './asset-validation.ts';
import { isAllowedAssetMime } from './validation.ts';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export interface IntentInput {
  requestKey: string; assetId: string | null; kind: AssetKind;
  name: string; mime: string; size: number; alt: string; caption: string | null; title: string | null;
}
const fail = (): never => { throw new AssetValidationError('Invalid upload request.'); };
export function parseIntentInput(value: unknown): IntentInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail();
  const row = value as Record<string, unknown>;
  if (Object.keys(row).some((key) => !['requestKey','assetId','kind','name','mime','size','alt','caption','title'].includes(key))) return fail();
  if (typeof row.requestKey !== 'string' || !UUID.test(row.requestKey)) return fail();
  if (row.assetId !== undefined && row.assetId !== null && (typeof row.assetId !== 'string' || !UUID.test(row.assetId))) return fail();
  const kind = validateAssetKind(row.kind), name = validateOriginalName(row.name);
  if (typeof row.mime !== 'string' || row.mime.length > 200 ||
      (row.mime !== '' && !isAllowedAssetMime(kind, row.mime))) return fail();
  if (typeof row.size !== 'number' || !Number.isSafeInteger(row.size) || row.size < 1 || row.size > MAX_ASSET_SIZE_BYTES[kind]) return fail();
  const metadata = validateAssetMetadata({ alt: row.alt, caption: row.caption ?? null, title: row.title ?? null });
  return { requestKey: row.requestKey.toLowerCase(), assetId: typeof row.assetId === 'string' ? row.assetId.toLowerCase() : null,
    kind, name, mime: row.mime, size: row.size, ...metadata };
}

/** Bounds actual stream bytes; neither Content-Length nor upstream MIME is trusted. */
export async function readUploadBytes(response: Response, limit: number): Promise<Uint8Array> {
  if (!response.ok || !response.body || !Number.isSafeInteger(limit) || limit < 1) return fail();
  const reader = response.body.getReader(), chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new AssetValidationError('File exceeds the size limit.');
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  if (!size) return fail();
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function readIntentJson(request: Request): Promise<unknown> {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers.get('content-type') ?? '')) return fail();
  const bytes = await readUploadBytes(new Response(request.body), 16384);
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { return fail(); }
}
