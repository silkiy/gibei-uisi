import type { SupabaseClient } from '@supabase/supabase-js';
import type { AdminUser } from './contracts.ts';
import { ASSET_SELECT, parseAsset, findAssetReferences } from './assets.ts';
import { removeStorageObject, reconcileAssetCleanup } from './asset-cleanup.ts';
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

function jsonPartial(message: string, extra: Record<string, unknown>, status = 500): Response {
  return Response.json({ error: message, ...extra }, { status, headers: JSON_HEADERS });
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

const ASSET_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hasValidAssetId(assetId: string): boolean {
  return ASSET_ID_PATTERN.test(assetId);
}

function idsMatch(left: string, right: string): boolean {
  return left.toLowerCase() === right.toLowerCase();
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
