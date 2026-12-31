import type { SupabaseClient } from '@supabase/supabase-js';
import { handleAssetCleanup, type AssetUploadRouteDependencies } from './asset-upload.ts';
import { AssetValidationError, MAX_ASSET_SIZE_BYTES, validateAssetContent } from './asset-validation.ts';
import { ADMIN_ASSETS_BUCKET, findAssetReferences, toSafeAssetResponse } from './assets.ts';
import { readIntentJson, parseIntentInput, readUploadBytes, UUID } from './upload-intent-input.ts';
import { QUARANTINE_BUCKET, parseUploadIntent, loadUploadIntent, cleanupUploadIntent,
  reconcileUploadIntents, appliedAsset, type UploadIntent } from './upload-intent-store.ts';

export interface IntentRouteDependencies extends AssetUploadRouteDependencies {
  supabaseUrl: string | undefined;
  fetchImpl?: typeof fetch;
}
const json = (body: unknown,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const error = (status: number,message: string) => json({error:message},status);
function sameOrigin(request: Request) {
  const origin=request.headers.get('origin');
  try { return !origin || new URL(origin).origin===new URL(request.url).origin; } catch { return false; }
}
async function authorize(request: Request,deps: IntentRouteDependencies): Promise<SupabaseClient|null> {
  if (!sameOrigin(request) || new URL(request.url).search) return null;
  try { const client=await deps.createSupabaseServerClient(); await deps.requireAdmin(client); return client; }
  catch { return null; }
}
function privateStorageUrl(raw: string,deps: IntentRouteDependencies,prefix: string) {
  if (!deps.supabaseUrl) throw new Error('Storage unavailable');
  const base=new URL(deps.supabaseUrl),url=new URL(raw);
  if (url.origin!==base.origin || url.username || url.password || !url.pathname.startsWith(prefix)) throw new Error('Storage unavailable');
  return url.toString();
}
function oneIntent(data: unknown) {
  if (!Array.isArray(data) || data.length!==1) throw new Error('Intent unavailable');
  return parseUploadIntent(data[0]);
}
async function success(client: SupabaseClient,intent: UploadIntent,deps: IntentRouteDependencies) {
  const asset=toSafeAssetResponse(appliedAsset(intent));
  const cleaned=await cleanupUploadIntent(client,intent.id);
  let revalidated=true;
  try { deps.revalidatePath('/'); deps.revalidatePath('/publikasi/[id]','page'); } catch { revalidated=false; }
  if (!cleaned || !revalidated) return json({error:'Asset applied; cleanup or revalidation incomplete.',
    applied:true,asset,oldObjectRemoved:cleaned,revalidated,reconciliationRequired:true},500);
  return json(asset,intent.previous_path?200:201);
}
export async function handleUploadIntent(request: Request,deps: IntentRouteDependencies): Promise<Response> {
  const client=await authorize(request,deps);
  if (!client) return error(403,'Admin access denied.');
  let input;
  try { input=parseIntentInput(await readIntentJson(request)); } catch { return error(400,'Invalid upload request.'); }
  try {
    await reconcileUploadIntents(client);
    if (input.assetId) {
      const current=await client.from('assets').select('storage_path').eq('id',input.assetId).maybeSingle();
      if (current.error) throw new Error('Unavailable');
      if (!current.data) return error(404,'Asset not found.');
      const refs=await findAssetReferences(client,input.assetId,current.data.storage_path);
      if (refs.storageReferences>0 || refs.documentationImagePath>0) return error(409,'Asset replacement is blocked by references.');
    }
    const begun=await client.rpc('begin_asset_upload',{p_kind:input.kind,p_name:input.name,p_mime:input.mime,p_size:input.size,
      p_alt:input.alt,p_caption:input.caption,p_title:input.title,p_asset_id:input.assetId,p_request_key:input.requestKey});
    if (begun.error) return error(begun.error.code==='54000'?409:begun.error.code==='22023'?400:503,'Upload cannot start; retry cleanup or check the file.');
    const intent=oneIntent(begun.data);
    if (intent.state==='applied') return json({intentId:intent.id,applied:true});
    if (intent.state!=='receiving' || Date.parse(intent.expires_at)<=Date.now()) return error(409,'Upload intent is no longer available.');
    const quarantine=client.storage.from(QUARANTINE_BUCKET);
    if ((await quarantine.exists(intent.quarantine_path)).data===true) return json({intentId:intent.id,uploaded:true},201);
    const signed=await quarantine.createSignedUploadUrl(intent.quarantine_path,{upsert:false});
    if (signed.error || !signed.data) {
      // A retry may race an already-issued capability. Failure to mint is not
      // proof that no other upload is in flight; leave the intent retryable.
      return error(503,'Upload authorization failed.');
    }
    const uploadUrl=privateStorageUrl(signed.data.signedUrl,deps,`/storage/v1/object/upload/sign/${QUARANTINE_BUCKET}/`);
    return json({intentId:intent.id,uploadUrl,expiresAt:intent.expires_at},201);
  } catch { return error(503,'Upload source unavailable.'); }
}
export async function handleUploadFinalize(request: Request,deps: IntentRouteDependencies): Promise<Response> {
  const client=await authorize(request,deps);
  if (!client) return error(403,'Admin access denied.');
  let id: string;
  try {
    const body=await readIntentJson(request) as Record<string,unknown>;
    if (!body || typeof body!=='object' || Array.isArray(body) || Object.keys(body).some((key)=>key!=='intentId') ||
        typeof body.intentId!=='string' || !UUID.test(body.intentId)) return error(400,'Invalid upload request.');
    id=body.intentId.toLowerCase();
  } catch { return error(400,'Invalid upload request.'); }
  let intent: UploadIntent | undefined,applyAttempted=false;
  try {
    const claimed=await client.rpc('claim_asset_upload',{p_id:id});
    if (claimed.error) throw new Error('Unavailable');
    if (!Array.isArray(claimed.data) || claimed.data.length!==1) return error(409,'Upload is busy, expired or unavailable.');
    intent=oneIntent(claimed.data);
    if (intent.state==='applied') return success(client,intent,deps);
    if (intent.state!=='claimed' || !intent.claim_token) throw new Error('Unavailable');
    const signed=await client.storage.from(QUARANTINE_BUCKET).createSignedUrl(intent.quarantine_path,60);
    if (signed.error || !signed.data) throw new Error('Unavailable');
    const url=privateStorageUrl(signed.data.signedUrl,deps,`/storage/v1/object/sign/${QUARANTINE_BUCKET}/`);
    const response=await (deps.fetchImpl??fetch)(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(30000)});
    const bytes=await readUploadBytes(response,MAX_ASSET_SIZE_BYTES[intent.kind]);
    const content=validateAssetContent({kind:intent.kind,originalName:intent.original_name,declaredMime:intent.declared_mime,bytes});
    if (content.sizeBytes!==intent.size_bytes || !intent.final_path.endsWith(content.extension)) throw new AssetValidationError('File changed during upload.');
    const stored=await client.storage.from(ADMIN_ASSETS_BUCKET).upload(intent.final_path,bytes,{contentType:content.mime,upsert:false});
    if (stored.error) throw new Error('Unavailable');
    applyAttempted=true;
    const applied=await client.rpc('apply_asset_upload',{p_id:id,p_token:intent.claim_token,p_mime:content.mime,p_size:content.sizeBytes});
    if (applied.error) throw new Error('Commit verification unavailable');
    if (applied.data!==true) {
      await cleanupUploadIntent(client,id,{claimToken:intent.claim_token});
      return error(409,'Asset changed or upload expired; previous asset preserved.');
    }
    return success(client,await loadUploadIntent(client,id),deps);
  } catch (caught) {
    if (applyAttempted) {
      // Lost COMMIT acknowledgement is not proof of failure. Never delete a
      // possibly applied final path; the atomic journal resolves later retry.
      try {
        const current=await loadUploadIntent(client,id);
        if (current.state==='applied') return success(client,current,deps);
      } catch { /* Preserve durable state for later reconciliation. */ }
      return json({error:'Upload verification incomplete; retry the same upload.',reconciliationRequired:true},503);
    }
    if (intent) await cleanupUploadIntent(client,id,{claimToken:intent.claim_token??undefined});
    return error(caught instanceof AssetValidationError?400:503,caught instanceof AssetValidationError?'Invalid file content or size.':'Upload cannot be finalized; retry with a new upload.');
  }
}

export async function rejectLegacyAssetUpload(request: Request,deps: IntentRouteDependencies): Promise<Response> {
  if (!await authorize(request,deps)) return error(403,'Admin access denied.');
  return error(410,'Use the validated direct-upload workflow.');
}

export async function handleUploadCleanup(request: Request,deps: IntentRouteDependencies): Promise<Response> {
  const legacy=await handleAssetCleanup(request,deps);
  if (!legacy.ok) return legacy;
  const counts=await legacy.json() as {processed:number;completed:number;failed:number;hasMore:boolean};
  try {
    const client=await deps.createSupabaseServerClient();
    await deps.requireAdmin(client);
    const intents=await reconcileUploadIntents(client);
    return json({processed:counts.processed+intents.processed,completed:counts.completed+intents.completed,
      failed:counts.failed+intents.failed,hasMore:counts.hasMore||intents.hasMore},
      counts.failed+intents.failed>0?503:200);
  } catch { return json({error:'Cleanup incomplete; retry.',...counts},503); }
}
