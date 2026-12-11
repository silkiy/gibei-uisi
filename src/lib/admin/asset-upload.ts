import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminUser } from './contracts.ts';
import {
  ADMIN_ASSETS_BUCKET,
  ASSET_SELECT,
  parseAsset,
  toSafeAssetResponse,
  type SafeAssetResponse,
} from './assets.ts';
import {
  ASSET_UPLOAD_FORM_KEYS,
  AssetValidationError,
  MAX_ASSET_SIZE_BYTES,
  assertOnlyFormDataKeys,
  generatedStoragePath,
  validateAssetContent,
  validateAssetKind,
  validateAssetMetadata,
} from './asset-validation.ts';

const JSON_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

const MAX_REQUEST_BYTES = Math.max(...Object.values(MAX_ASSET_SIZE_BYTES)) + 64 * 1024;

type RequireAdmin = (supabaseClient?: SupabaseClient) => Promise<AdminUser>;
type CreateSupabaseServerClient = () => Promise<SupabaseClient>;
type RevalidatePath = (path: string) => void;

export interface AssetUploadRouteDependencies {
  requireAdmin: RequireAdmin;
  createSupabaseServerClient: CreateSupabaseServerClient;
  revalidatePath: RevalidatePath;
}

function jsonError(status: number, message: string): Response {
  return Response.json({ error: message }, { status, headers: JSON_HEADERS });
}

function jsonSuccess(asset: SafeAssetResponse, status = 201): Response {
  return Response.json(asset, { status, headers: JSON_HEADERS });
}

function isAssetValidationError(error: unknown): error is AssetValidationError {
  return error instanceof AssetValidationError;
}

function validationStatus(error: AssetValidationError): number {
  return error.message === 'File exceeds the size limit.' ? 413 : 400;
}

async function removeGeneratedObject(supabase: SupabaseClient, storagePath: string): Promise<void> {
  try {
    await supabase.storage.from(ADMIN_ASSETS_BUCKET).remove([storagePath]);
  } catch {
    // Best-effort cleanup; never expose storage errors or signed URLs.
  }
}

async function removeGeneratedMetadata(supabase: SupabaseClient, assetId: string): Promise<void> {
  try {
    await supabase.from('assets').delete().eq('id', assetId);
  } catch {
    // Best-effort cleanup; never expose database internals.
  }
}

function checkContentLength(request: Request): 'ok' | 'too-large' | 'invalid' | 'absent' {
  const raw = request.headers.get('content-length');
  if (raw === null) return 'absent';
  if (!/^\d+$/.test(raw)) return 'invalid';
  return Number(raw) > MAX_REQUEST_BYTES ? 'too-large' : 'ok';
}

export async function handleAssetUpload(
  request: Request,
  deps: AssetUploadRouteDependencies,
): Promise<Response> {
  let supabase: SupabaseClient;
  let admin: AdminUser;
  try {
    supabase = await deps.createSupabaseServerClient();
    admin = await deps.requireAdmin(supabase);
  } catch {
    return jsonError(403, 'Admin access denied.');
  }

  const contentLength = checkContentLength(request);
  if (contentLength === 'too-large') return jsonError(413, 'File exceeds the size limit.');
  if (contentLength === 'invalid') return jsonError(400, 'Invalid request body.');

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) return jsonError(400, 'Invalid request body.');

  let formData: FormData;
  try {
    formData = await request.formData();
    assertOnlyFormDataKeys(formData, ASSET_UPLOAD_FORM_KEYS);
  } catch (error) {
    if (isAssetValidationError(error)) return jsonError(400, error.message);
    return jsonError(400, 'Invalid request body.');
  }

  let kind;
  let metadata;
  let file;
  try {
    kind = validateAssetKind(formData.get('kind'));
    const rawFile = formData.get('file');
    if (typeof File === 'undefined' || !(rawFile instanceof File)) throw new AssetValidationError('File is required.');
    file = rawFile;
    if (file.size === 0) throw new AssetValidationError('File is empty.');
    if (file.size > MAX_ASSET_SIZE_BYTES[kind]) return jsonError(413, 'File exceeds the size limit.');
    metadata = validateAssetMetadata({
      alt: formData.get('alt') ?? '',
      caption: formData.get('caption') ?? null,
      title: formData.get('title') ?? null,
    });
  } catch (error) {
    if (isAssetValidationError(error)) return jsonError(validationStatus(error), error.message);
    return jsonError(400, 'Invalid request body.');
  }

  let content;
  let bytes: Uint8Array;
  try {
    const arrayBuffer = await file.arrayBuffer();
    bytes = new Uint8Array(arrayBuffer);
    if (bytes.byteLength === 0) throw new AssetValidationError('File is empty.');
    if (bytes.byteLength > MAX_ASSET_SIZE_BYTES[kind]) return jsonError(413, 'File exceeds the size limit.');
    content = validateAssetContent({
      kind,
      originalName: file.name,
      declaredMime: file.type,
      bytes,
    });
  } catch (error) {
    if (isAssetValidationError(error)) return jsonError(validationStatus(error), error.message);
    return jsonError(400, 'Invalid file.');
  }

  const assetId = randomUUID();
  let storagePath: string;
  try {
    storagePath = generatedStoragePath(kind, assetId, content.extension, randomUUID());
  } catch {
    return jsonError(400, 'Invalid file.');
  }

  const uploadResult = await supabase.storage
    .from(ADMIN_ASSETS_BUCKET)
    .upload(storagePath, bytes, { contentType: content.mime, upsert: false })
    .catch(() => ({ data: null, error: { message: 'upload failed' } }));
  if (uploadResult.error) {
    await removeGeneratedObject(supabase, storagePath);
    return jsonError(500, 'Asset upload failed.');
  }

  try {
    const insertResult = await supabase
      .from('assets')
      .insert({
        id: assetId,
        kind,
        mime: content.mime,
        size_bytes: content.sizeBytes,
        storage_path: storagePath,
        bucket: ADMIN_ASSETS_BUCKET,
        width: null,
        height: null,
        alt: metadata.alt,
        caption: metadata.caption,
        title: metadata.title,
        is_public: true,
        owner_admin_id: admin.id,
      })
      .select(ASSET_SELECT)
      .single();
    if (insertResult.error) throw new Error('Insert failed');
    const inserted = parseAsset(insertResult.data);
    if (!inserted) throw new Error('Inserted asset invalid');
    deps.revalidatePath('/');
    return jsonSuccess(toSafeAssetResponse(inserted));
  } catch {
    await removeGeneratedObject(supabase, storagePath);
    await removeGeneratedMetadata(supabase, assetId);
    return jsonError(500, 'Asset upload failed.');
  }
}
