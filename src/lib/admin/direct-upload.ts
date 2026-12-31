import type { IntentInput } from './upload-intent-input.ts';

/** Browser gets a quarantine-only capability, never an administrator JWT. */
export async function uploadAssetDirect(
  file: File,input: Omit<IntentInput,'name'|'mime'|'size'>,
  config: { supabaseUrl?: string;publishableKey?: string;fetchImpl?: typeof fetch },
): Promise<Response> {
  if (!config.supabaseUrl || !config.publishableKey) throw new Error('Upload source is not configured.');
  const base=new URL(config.supabaseUrl);
  if (base.username || base.password || (base.protocol!=='https:' &&
      !(base.protocol==='http:' && ['127.0.0.1','localhost'].includes(base.hostname)))) throw new Error('Invalid upload source.');
  const send=config.fetchImpl??fetch;
  const started=await send('/api/admin/assets/intents',{method:'POST',credentials:'same-origin',
    headers:{'content-type':'application/json'},body:JSON.stringify({...input,name:file.name,mime:file.type,size:file.size})});
  const value=await started.clone().json().catch(()=>null);
  if (!started.ok) return started;
  if (!value || typeof value.intentId!=='string' || !/^[0-9a-f-]{36}$/i.test(value.intentId)) throw new Error('Invalid upload authorization.');
  if (value.applied!==true && value.uploaded!==true) {
    if (typeof value.uploadUrl!=='string') throw new Error('Invalid upload authorization.');
    const url=new URL(value.uploadUrl);
    if (url.origin!==base.origin || url.username || url.password ||
        !url.pathname.startsWith('/storage/v1/object/upload/sign/admin-quarantine/') || !url.searchParams.get('token'))
      throw new Error('Invalid upload authorization.');
    let uploaded: Response;
    try {
      uploaded=await send(url.toString(),{method:'PUT',body:file,credentials:'omit',redirect:'error',
        cache:'no-store',referrerPolicy:'no-referrer',
        headers:{apikey:config.publishableKey,'content-type':file.type||'application/octet-stream'}});
    } catch { throw new Error('Upload interrupted. Retry the same file.'); }
    if (!uploaded.ok) throw new Error('Upload interrupted. Retry the same file.');
    await uploaded.arrayBuffer();
  }
  return send('/api/admin/assets/intents/finalize',{method:'POST',credentials:'same-origin',
    headers:{'content-type':'application/json'},body:JSON.stringify({intentId:value.intentId})});
}
