import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminUser } from './contracts.ts';
import {
  ADMIN_ASSETS_BUCKET,
  ASSET_SELECT,
  parseAsset,
  toSafeAssetResponse,
  findAssetReferences,
  type SafeAssetResponse,
} from './assets.ts';
import {
  ASSET_REPLACE_FORM_KEYS,
  ASSET_UPLOAD_FORM_KEYS,
  AssetValidationError,
  MAX_ASSET_SIZE_BYTES,
  generatedStoragePath,
  validateAssetContent,
  validateAssetKind,
  validateAssetMetadata,
} from './asset-validation.ts';
import { readAssetFormData } from './asset-request.ts';
import { removeStorageObject, reserveAssetUpload, reconcileAssetCleanup } from './asset-cleanup.ts';

export { removeStorageObject } from './asset-cleanup.ts';

const JSON_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
};

type RequireAdmin = (supabaseClient?: SupabaseClient) => Promise<AdminUser>;
type CreateSupabaseServerClient = () => Promise<SupabaseClient>;
type RevalidatePath = (path: string, type?: 'page') => void;

export interface AssetUploadRouteDependencies {
  requireAdmin: RequireAdmin;
  createSupabaseServerClient: CreateSupabaseServerClient;
  revalidatePath: RevalidatePath;
}

function revalidateAssetViews(deps: AssetUploadRouteDependencies): void {
  deps.revalidatePath('/');
  // Conservative pattern invalidation also covers shared covers/files and
  // partial-applied operations without adding a racy reference lookup.
  deps.revalidatePath('/publikasi/[id]', 'page');
}

function jsonError(status: number, message: string): Response {
  return Response.json({ error: message }, { status, headers: JSON_HEADERS });
}

function jsonSuccess(asset: SafeAssetResponse, status = 201): Response {
  return Response.json(asset, { status, headers: JSON_HEADERS });
}

function jsonPartial(message: string, extra: Record<string, unknown>, status = 500): Response {
  return Response.json({ error: message, ...extra }, { status, headers: JSON_HEADERS });
}

function isAssetValidationError(error: unknown): error is AssetValidationError {
  return error instanceof AssetValidationError;
}

function validationStatus(error: AssetValidationError): number {
  return error.message === 'File exceeds the size limit.' ? 413 : 400;
}

async function removeGeneratedMetadata(supabase: SupabaseClient, assetId: string, storagePath: string): Promise<boolean> {
  try {
    const currentState = await readAssetStorageState(supabase, assetId);
    if (currentState === null) return true;
    if (!idsMatch(currentState.id, assetId) || currentState.storagePath !== storagePath) return false;
    const result = await supabase
      .from('assets')
      .delete()
      .eq('id', assetId)
      .eq('kind', currentState.kind)
      .eq('storage_path', storagePath)
      .select('id')
      .maybeSingle();
    if (!result.error && result.data && idsMatch(result.data.id, assetId)) return true;
    const afterState = await readAssetStorageState(supabase, assetId);
    return afterState === null;
  } catch {
    return false;
  }
}

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (origin === null) return true;
  try {
    const originUrl = new URL(origin);
    const requestUrl = new URL(request.url);
    return originUrl.origin === requestUrl.origin;
  } catch {
    return false;
  }
}

interface AssetStorageState {
  id: string;
  kind: string;
  storagePath: string;
}

async function readAssetStorageState(supabase: SupabaseClient, assetId: string): Promise<AssetStorageState | null> {
  const result = await supabase.from('assets').select('id,kind,storage_path').eq('id', assetId).maybeSingle();
  if (result.error) throw new Error('Asset read failed');
  if (!result.data) return null;
  return {
    id: result.data.id,
    kind: result.data.kind,
    storagePath: result.data.storage_path,
  };
}

async function removeUnreferencedObject(supabase: SupabaseClient, assetId: string, storagePath: string): Promise<boolean> {
  try {
    const references = await findAssetReferences(supabase, assetId, storagePath);
    // ID references follow the current object, not a losing replacement upload.
    // Database retirement below is the final guard against deleting a current path.
    if (references.storageReferences !== 0 || references.documentationImagePath !== 0) return false;
    return await removeStorageObject(supabase, storagePath);
  } catch {
    return false;
  }
}

export async function handleAssetUpload(
  request: Request,
  deps: AssetUploadRouteDependencies,
): Promise<Response> {
  if (!isSameOrigin(request)) return jsonError(403, 'Invalid request origin.');
  let supabase: SupabaseClient;
  let admin: AdminUser;
  try {
    supabase = await deps.createSupabaseServerClient();
    admin = await deps.requireAdmin(supabase);
  } catch {
    return jsonError(403, 'Admin access denied.');
  }

  let formData: FormData;
  try {
    formData = await readAssetFormData(request, ASSET_UPLOAD_FORM_KEYS);
  } catch (error) {
    if (isAssetValidationError(error)) return jsonError(validationStatus(error), error.message);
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

  if (!(await reserveAssetUpload(supabase, assetId, storagePath))) return jsonError(500, 'Asset upload reservation failed.');

  const uploadResult = await supabase.storage
    .from(ADMIN_ASSETS_BUCKET)
    .upload(storagePath, bytes, { contentType: content.mime, upsert: false })
    .catch(() => ({ data: null, error: { message: 'upload failed' } }));
  if (uploadResult.error) {
    const objectRemoved = await removeStorageObject(supabase, storagePath);
    return jsonError(500, objectRemoved ? 'Asset upload failed.' : 'Asset upload failed; partial object cleanup failed.');
  }

  let inserted;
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
    inserted = parseAsset(insertResult.data);
    if (!inserted) throw new Error('Inserted asset invalid');
  } catch {
    const metadataRemoved = await removeGeneratedMetadata(supabase, assetId, storagePath);
    let objectRemoved = false;
    if (metadataRemoved) {
      objectRemoved = await removeUnreferencedObject(supabase, assetId, storagePath);
    }
    const cleanupSucceeded = metadataRemoved && objectRemoved;
    return jsonPartial(cleanupSucceeded ? 'Asset upload failed.' : 'Asset upload failed; partial cleanup failed.', {
      applied: false,
      metadataRemoved,
      objectRemoved,
      reconciliationRequired: !cleanupSucceeded,
    });
  }

  let revalidationFailed = false;
  try { revalidateAssetViews(deps); } catch { revalidationFailed = true; }
  if (revalidationFailed) {
    return jsonPartial('Asset upload applied; revalidation failed.', {
      applied: true,
      revalidated: false,
      asset: toSafeAssetResponse(inserted),
    });
  }
  return jsonSuccess(toSafeAssetResponse(inserted));
}

const ASSET_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hasValidAssetId(assetId: string): boolean {
  return ASSET_ID_PATTERN.test(assetId);
}

function idsMatch(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
}

export async function handleAssetReplace(
  request: Request,
  assetId: string,
  deps: AssetUploadRouteDependencies,
): Promise<Response> {
  if (!isSameOrigin(request)) return jsonError(403, 'Invalid request origin.');
  let supabase: SupabaseClient;
  try {
    supabase = await deps.createSupabaseServerClient();
    await deps.requireAdmin(supabase);
  } catch {
    return jsonError(403, 'Admin access denied.');
  }
  if (!hasValidAssetId(assetId)) return jsonError(400, 'Asset id is invalid.');
  assetId = assetId.toLowerCase();

  let formData: FormData;
  try {
    formData = await readAssetFormData(request, ASSET_REPLACE_FORM_KEYS);
  } catch (error) {
    if (isAssetValidationError(error)) return jsonError(validationStatus(error), error.message);
    return jsonError(400, 'Invalid request body.');
  }

  let currentAsset;
  let references;
  try {
    const currentResult = await supabase.from('assets').select(ASSET_SELECT).eq('id', assetId).maybeSingle();
    if (currentResult.error) throw new Error('Asset read failed');
    currentAsset = currentResult.data ? parseAsset(currentResult.data) : null;
    if (!currentAsset) return jsonError(404, 'Asset not found.');
    references = await findAssetReferences(supabase, assetId, currentAsset.storagePath);
  } catch {
    return jsonError(500, 'Asset replacement failed.');
  }
  if (references.storageReferences > 0 || references.documentationImagePath > 0) {
    return jsonError(409, 'Asset replacement is blocked by references.');
  }

  let metadata;
  let file;
  try {
    const rawFile = formData.get('file');
    if (typeof File === 'undefined' || !(rawFile instanceof File)) throw new AssetValidationError('File is required.');
    file = rawFile;
    if (file.size === 0) throw new AssetValidationError('File is empty.');
    if (file.size > MAX_ASSET_SIZE_BYTES[currentAsset.kind]) return jsonError(413, 'File exceeds the size limit.');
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
    if (bytes.byteLength > MAX_ASSET_SIZE_BYTES[currentAsset.kind]) return jsonError(413, 'File exceeds the size limit.');
    content = validateAssetContent({
      kind: currentAsset.kind,
      originalName: file.name,
      declaredMime: file.type,
      bytes,
    });
  } catch (error) {
    if (isAssetValidationError(error)) return jsonError(validationStatus(error), error.message);
    return jsonError(400, 'Invalid file.');
  }

  let newStoragePath: string;
  try {
    newStoragePath = generatedStoragePath(currentAsset.kind, currentAsset.id, content.extension, randomUUID());
  } catch {
    return jsonError(400, 'Invalid file.');
  }

  if (!(await reserveAssetUpload(supabase, assetId, newStoragePath))) return jsonError(500, 'Asset replacement reservation failed.');

  const uploadResult = await supabase.storage
    .from(ADMIN_ASSETS_BUCKET)
    .upload(newStoragePath, bytes, { contentType: content.mime, upsert: false })
    .catch(() => ({ data: null, error: { message: 'upload failed' } }));
  if (uploadResult.error) {
    const objectRemoved = await removeStorageObject(supabase, newStoragePath);
    return jsonError(500, objectRemoved ? 'Asset replacement failed.' : 'Asset replacement failed; partial object cleanup failed.');
  }

  const oldStoragePath = currentAsset.storagePath;
  const replacement = {
    ...currentAsset,
    mime: content.mime,
    sizeBytes: content.sizeBytes,
    storagePath: newStoragePath,
    width: null,
    height: null,
    alt: metadata.alt,
    caption: metadata.caption,
    title: metadata.title,
  };
  try {
    const updateResult = await supabase
      .from('assets')
      .update({
        mime: content.mime,
        size_bytes: content.sizeBytes,
        storage_path: newStoragePath,
        width: null,
        height: null,
        alt: metadata.alt,
        caption: metadata.caption,
        title: metadata.title,
      })
      .eq('id', assetId)
      .eq('kind', currentAsset.kind)
      .eq('storage_path', oldStoragePath)
      .select('id,kind,storage_path')
      .maybeSingle();
    if (updateResult.error) throw new Error('Update failed');
    const updatedRow = updateResult.data;
    if (
      !updatedRow ||
      !idsMatch(updatedRow.id, assetId) ||
      updatedRow.kind !== currentAsset.kind ||
      updatedRow.storage_path !== newStoragePath
    ) {
      throw new Error('No verified row update');
    }
  } catch {
    let currentState: AssetStorageState | null | undefined;
    let stateRead = true;
    try {
      currentState = await readAssetStorageState(supabase, assetId);
    } catch {
      currentState = undefined;
      stateRead = false;
    }
    const idAndKindMatch =
      currentState !== null &&
      currentState !== undefined &&
      idsMatch(currentState.id, assetId) &&
      currentState.kind === currentAsset.kind;
    const currentStoragePath = currentState?.storagePath;

    if (idAndKindMatch && currentStoragePath === newStoragePath) {
      let revalidationFailed = false;
      try { revalidateAssetViews(deps); } catch { revalidationFailed = true; }
      return jsonPartial('Asset replacement applied; verification incomplete; reconciliation required.', {
        applied: true,
        oldObjectRemoved: false,
        revalidated: !revalidationFailed,
        asset: toSafeAssetResponse(replacement),
        reconciliationRequired: true,
      });
    }

    if (stateRead && idAndKindMatch && currentStoragePath !== newStoragePath) {
      const newObjectRemoved = await removeUnreferencedObject(supabase, assetId, newStoragePath);
      if (newObjectRemoved) return jsonError(500, 'Asset replacement failed.');
      return jsonPartial('Asset replacement verification incomplete; reconciliation required.', { reconciliationRequired: true });
    }
    if (stateRead && currentState === null) {
      const newObjectRemoved = await removeUnreferencedObject(supabase, assetId, newStoragePath);
      if (newObjectRemoved) return jsonError(500, 'Asset replacement failed.');
      return jsonPartial('Asset replacement verification incomplete; reconciliation required.', { reconciliationRequired: true });
    }
    return jsonPartial('Asset replacement verification incomplete; reconciliation required.', { reconciliationRequired: true });
  }

  const oldObjectRemoved = await removeStorageObject(supabase, oldStoragePath);
  let revalidationFailed = false;
  try {
    revalidateAssetViews(deps);
  } catch {
    revalidationFailed = true;
  }
  if (!oldObjectRemoved || revalidationFailed) {
    return jsonPartial(
      oldObjectRemoved ? 'Asset replacement applied; revalidation failed.' : 'Asset replacement applied; old object cleanup failed.',
      {
        applied: true,
        oldObjectRemoved,
        revalidated: !revalidationFailed,
        asset: toSafeAssetResponse(replacement),
      },
    );
  }
  return jsonSuccess(toSafeAssetResponse(replacement), 200);
}

export async function handleAssetDelete(
  request: Request,
  assetId: string,
  deps: AssetUploadRouteDependencies,
): Promise<Response> {
  if (!isSameOrigin(request)) return jsonError(403, 'Invalid request origin.');
  let supabase: SupabaseClient;
  try {
    supabase = await deps.createSupabaseServerClient();
    await deps.requireAdmin(supabase);
  } catch {
    return jsonError(403, 'Admin access denied.');
  }
  if (!hasValidAssetId(assetId)) return jsonError(400, 'Asset id is invalid.');
  assetId = assetId.toLowerCase();

  let currentAsset;
  try {
    const currentResult = await supabase.from('assets').select(ASSET_SELECT).eq('id', assetId).maybeSingle();
    if (currentResult.error) throw new Error('Asset read failed');
    currentAsset = currentResult.data ? parseAsset(currentResult.data) : null;
  } catch {
    return jsonError(500, 'Asset deletion failed.');
  }
  if (!currentAsset) return jsonError(404, 'Asset not found.');

  let references;
  try {
    references = await findAssetReferences(supabase, assetId, currentAsset.storagePath);
  } catch {
    return jsonError(500, 'Asset deletion failed.');
  }
  if (references.total > 0) {
    return Response.json(
      { error: 'Referenced assets cannot be deleted.', references },
      { status: 409, headers: JSON_HEADERS },
    );
  }

  try {
    const deleteResult = await supabase
      .from('assets')
      .delete()
      .eq('id', assetId)
      .eq('storage_path', currentAsset.storagePath)
      .eq('kind', currentAsset.kind)
      .select('id')
      .maybeSingle();
    if (deleteResult.error || !deleteResult.data || !idsMatch(deleteResult.data.id, assetId)) throw new Error('No verified row deletion');
  } catch {
    return jsonError(500, 'Asset deletion failed.');
  }

  const objectRemoved = await removeStorageObject(supabase, currentAsset.storagePath);
  let revalidationFailed = false;
  try {
    revalidateAssetViews(deps);
  } catch {
    revalidationFailed = true;
  }
  if (!objectRemoved || revalidationFailed) {
    return jsonPartial(objectRemoved ? 'Asset metadata removed; revalidation failed.' : 'Asset metadata removed; object cleanup failed.', {
      metadataRemoved: true,
      objectRemoved,
      revalidated: !revalidationFailed,
    });
  }
  return Response.json({ ok: true, id: assetId }, { status: 200, headers: JSON_HEADERS });
}

export async function handleAssetCleanup(request: Request, deps: AssetUploadRouteDependencies): Promise<Response> {
  if (!isSameOrigin(request)) return jsonError(403, 'Invalid request origin.');
  let supabase: SupabaseClient;
  try {
    supabase = await deps.createSupabaseServerClient();
    await deps.requireAdmin(supabase);
  } catch {
    return jsonError(403, 'Admin access denied.');
  }
  if (new URL(request.url).search) return jsonError(400, 'Invalid request body.');
  // Next may provide an empty stream rather than null for a bodyless POST.
  if (request.body) {
    const reader = request.body.getReader();
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value.byteLength > 0) {
          await reader.cancel();
          return jsonError(400, 'Invalid request body.');
        }
      }
    } catch {
      return jsonError(400, 'Invalid request body.');
    } finally {
      reader.releaseLock();
    }
  }
  try {
    const result = await reconcileAssetCleanup(supabase);
    if (result.failed) return jsonPartial('Asset cleanup incomplete; retry required.', { ...result });
    return Response.json(result, { status: 200, headers: JSON_HEADERS });
  } catch {
    return jsonError(500, 'Asset cleanup failed; retry required.');
  }
}
