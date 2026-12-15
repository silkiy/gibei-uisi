import type { SupabaseClient } from '@supabase/supabase-js';
import { ADMIN_ASSETS_BUCKET } from './assets.ts';
import { isSafeStoragePath } from './validation.ts';

export async function reserveAssetUpload(supabase: SupabaseClient, assetId: string, storagePath: string): Promise<boolean> {
  if (!isSafeStoragePath(storagePath)) return false;
  try {
    const result = await supabase.rpc('reserve_asset_object_upload', { p_storage_path: storagePath, p_asset_id: assetId });
    return !result.error && result.data === true;
  } catch {
    return false;
  }
}

/** Retirement is permanent: no metadata writer can acquire this path during Storage deletion. */
export async function removeStorageObject(supabase: SupabaseClient, storagePath: string): Promise<boolean> {
  if (!isSafeStoragePath(storagePath)) return false;
  try {
    const prepared = await supabase.rpc('prepare_asset_object_cleanup', { p_storage_path: storagePath });
    if (prepared.error || prepared.data !== true) return false;
    const storage = supabase.storage.from(ADMIN_ASSETS_BUCKET);
    const removed = await storage.remove([storagePath]);
    if (removed.error) return false;
    const check = await storage.exists(storagePath);
    if (check.data !== false) return false;
    const completed = await supabase.rpc('complete_asset_object_cleanup', { p_storage_path: storagePath });
    return !completed.error && completed.data === true;
  } catch {
    // The pending record survives errors, timeouts, and a process restart.
    return false;
  }
}

export interface AssetCleanupResult {
  processed: number;
  completed: number;
  failed: number;
  hasMore: boolean;
}

/** Explicit admin retry; bounded, idempotent, and never returns private object paths. */
export async function reconcileAssetCleanup(supabase: SupabaseClient): Promise<AssetCleanupResult> {
  const expired = await supabase.rpc('retire_expired_asset_uploads');
  if (expired.error || !Number.isInteger(expired.data) || expired.data < 0 || expired.data > 10) {
    throw new Error('Cleanup queue unavailable.');
  }
  const result = await supabase
    .from('asset_object_lifecycle')
    .select('storage_path')
    .eq('state', 'retired')
    .is('cleaned_at', null)
    .order('last_attempt_at', { ascending: true, nullsFirst: true })
    .order('created_at', { ascending: true })
    .order('storage_path', { ascending: true })
    .limit(11);
  if (result.error || !Array.isArray(result.data)) throw new Error('Cleanup queue unavailable.');
  const paths: string[] = [];
  for (const row of result.data) {
    if (typeof row?.storage_path !== 'string' || !isSafeStoragePath(row.storage_path)) {
      throw new Error('Cleanup queue invalid.');
    }
    paths.push(row.storage_path);
  }
  let completed = 0;
  for (const path of paths.slice(0, 10)) {
    if (await removeStorageObject(supabase, path)) completed += 1;
  }
  const processed = Math.min(paths.length, 10);
  return { processed, completed, failed: processed - completed, hasMore: paths.length > 10 || expired.data === 10 };
}
