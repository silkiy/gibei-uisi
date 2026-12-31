import type { SupabaseClient } from '@supabase/supabase-js';
import { parseAsset } from './assets.ts';
import { removeStorageObject } from './asset-cleanup.ts';
import { isAssetKind, isSafeStoragePath } from './validation.ts';
import { MAX_ASSET_SIZE_BYTES, validateAssetMetadata } from './asset-validation.ts';
import { UUID } from './upload-intent-input.ts';

export const QUARANTINE_BUCKET = 'admin-quarantine';
export function parseUploadIntent(value: unknown) {
  if (!value || typeof value !== 'object') throw new Error('Intent unavailable');
  const r = value as Record<string, unknown>;
  if (typeof r.id !== 'string' || !UUID.test(r.id) || typeof r.asset_id !== 'string' || !UUID.test(r.asset_id) ||
      !isAssetKind(r.kind) || typeof r.original_name !== 'string' || typeof r.declared_mime !== 'string' ||
      typeof r.size_bytes !== 'number' || !Number.isSafeInteger(r.size_bytes) || r.size_bytes<1 ||
      r.size_bytes>MAX_ASSET_SIZE_BYTES[r.kind] || r.quarantine_path!==`${r.id}/upload.bin` ||
      typeof r.final_path!=='string' || !isSafeStoragePath(r.final_path) || !r.final_path.startsWith(`${r.kind}/${r.asset_id}/`) ||
      (r.previous_path!==null && (typeof r.previous_path!=='string' || !isSafeStoragePath(r.previous_path))) ||
      typeof r.state!=='string' || !['receiving','claimed','applied','retired'].includes(r.state) ||
      typeof r.expires_at!=='string' || !Number.isFinite(Date.parse(r.expires_at)) ||
      (r.claim_token!==null && (typeof r.claim_token!=='string' || !UUID.test(r.claim_token))) ||
      (r.claim_expires_at!==null && (typeof r.claim_expires_at!=='string' || !Number.isFinite(Date.parse(r.claim_expires_at)))))
    throw new Error('Intent unavailable');
  const metadata = validateAssetMetadata({ alt:r.alt,caption:r.caption,title:r.title });
  if (r.state==='claimed' && (typeof r.claim_token!=='string' || typeof r.claim_expires_at!=='string')) throw new Error('Intent unavailable');
  return { id:r.id,asset_id:r.asset_id,kind:r.kind,original_name:r.original_name,declared_mime:r.declared_mime,
    size_bytes:r.size_bytes,quarantine_path:r.quarantine_path as string,final_path:r.final_path,
    previous_path:r.previous_path as string|null,state:r.state,expires_at:r.expires_at,
    claim_token:r.claim_token as string|null,claim_expires_at:r.claim_expires_at as string|null,
    applied_asset:r.applied_asset,...metadata };
}
export type UploadIntent = ReturnType<typeof parseUploadIntent>;
export async function loadUploadIntent(client: SupabaseClient, id: string): Promise<UploadIntent> {
  if (!UUID.test(id)) throw new Error('Intent unavailable');
  const result = await client.from('asset_upload_intents').select('*').eq('id',id).maybeSingle();
  if (result.error || !result.data) throw new Error('Intent unavailable');
  return parseUploadIntent(result.data);
}
export function appliedAsset(intent: UploadIntent) {
  const asset = parseAsset(intent.applied_asset);
  if (intent.state!=='applied' || !asset || asset.id!==intent.asset_id || asset.storagePath!==intent.final_path) throw new Error('Result unavailable');
  return asset;
}
function expired(intent: UploadIntent) {
  return intent.state==='receiving' ? Date.parse(intent.expires_at)<=Date.now()
    : intent.state==='claimed' && intent.claim_expires_at!==null && Date.parse(intent.claim_expires_at)<=Date.now();
}
/** Durable intent retirement precedes any Storage removal. No raw paths returned. */
export async function cleanupUploadIntent(client: SupabaseClient, id: string, abort?: { claimToken?: string }): Promise<boolean> {
  try {
    let intent = await loadUploadIntent(client,id);
    if (!['applied','retired'].includes(intent.state)) {
      if (!abort && !expired(intent)) return false;
      const retired = await client.rpc('retire_asset_upload',{p_id:id,p_token:abort?.claimToken??null});
      if (retired.error || retired.data!==true) return false;
      intent = await loadUploadIntent(client,id);
    }
    if (!['applied','retired'].includes(intent.state)) return false;
    const storage = client.storage.from(QUARANTINE_BUCKET);
    if ((await storage.remove([intent.quarantine_path])).error) return false;
    if ((await storage.exists(intent.quarantine_path)).data!==false) return false;
    if (intent.state==='retired' && !await removeStorageObject(client,intent.final_path)) return false;
    if (intent.state==='applied' && intent.previous_path && !await removeStorageObject(client,intent.previous_path)) return false;
    const done = await client.rpc('complete_asset_upload_cleanup',{p_id:id});
    return !done.error && done.data===true;
  } catch { return false; } // Journal remains retryable; never report false success.
}
export async function reconcileUploadIntents(client: SupabaseClient) {
  const result = await client.from('asset_upload_intents').select('*').is('cleaned_at',null).order('created_at').order('id').limit(10);
  if (result.error || !Array.isArray(result.data)) throw new Error('Upload queue unavailable');
  let processed=0,completed=0;
  for (const value of result.data) {
    const intent=parseUploadIntent(value);
    if (!['applied','retired'].includes(intent.state) && !expired(intent)) continue;
    processed++;
    if (await cleanupUploadIntent(client,intent.id)) completed++;
  }
  return { processed,completed,failed:processed-completed,hasMore:result.data.length===10 };
}
