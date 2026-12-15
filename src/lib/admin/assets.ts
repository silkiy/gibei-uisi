import type { SupabaseClient } from '@supabase/supabase-js';
import type { Asset } from './contracts.ts';
import { isAllowedAssetMime, isAssetKind, isSafeStoragePath } from './validation.ts';

export const ADMIN_ASSETS_BUCKET = 'admin-assets';
export const SIGNED_URL_EXPIRES_IN = 60;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSafeAssetMetadata(value: unknown): value is Asset {
  if (typeof value !== 'object' || value === null) return false;
  const asset = value as Partial<Asset>;
  if (typeof asset.id !== 'string' || !UUID_PATTERN.test(asset.id)) return false;
  if (typeof asset.kind !== 'string' || !isAssetKind(asset.kind)) return false;
  if (typeof asset.mime !== 'string' || asset.mime !== asset.mime.toLowerCase()) return false;
  if (!isAllowedAssetMime(asset.kind, asset.mime)) return false;
  if (typeof asset.storagePath !== 'string' || !isSafeStoragePath(asset.storagePath)) return false;
  if (asset.bucket !== ADMIN_ASSETS_BUCKET) return false;
  if (typeof asset.sizeBytes !== 'number' || !Number.isSafeInteger(asset.sizeBytes) || asset.sizeBytes <= 0) return false;
  if (asset.width !== null && (typeof asset.width !== 'number' || !Number.isSafeInteger(asset.width) || asset.width <= 0)) return false;
  if (asset.height !== null && (typeof asset.height !== 'number' || !Number.isSafeInteger(asset.height) || asset.height <= 0)) return false;
  if (typeof asset.alt !== 'string' || asset.alt.length > 500) return false;
  if (asset.caption !== null && (typeof asset.caption !== 'string' || asset.caption.length > 1000)) return false;
  if (asset.title !== null && (typeof asset.title !== 'string' || asset.title.length > 255)) return false;
  if (typeof asset.isPublic !== 'boolean') return false;
  if (typeof asset.createdAt !== 'string' || asset.createdAt.length === 0) return false;
  return true;
}

function stringOr(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' ? value : null;
}

export function parseAsset(value: unknown): Asset | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  const kind = stringOr(row.kind);
  if (!isAssetKind(kind)) return null;

  const asset: Asset = {
    id: stringOr(row.id),
    kind,
    storagePath: stringOr(row.storagePath ?? row.storage_path),
    bucket: stringOr(row.bucket),
    mime: stringOr(row.mime).toLowerCase(),
    sizeBytes: typeof row.sizeBytes === 'number' ? row.sizeBytes : typeof row.size_bytes === 'number' ? row.size_bytes : 0,
    width: numberOrNull(row.width),
    height: numberOrNull(row.height),
    alt: stringOr(row.alt),
    caption: typeof (row.caption ?? null) === 'string' ? stringOr(row.caption) : null,
    title: typeof (row.title ?? null) === 'string' ? stringOr(row.title) : null,
    isPublic: row.isPublic === true || row.is_public === true,
    createdAt: stringOr(row.createdAt ?? row.created_at, new Date(0).toISOString()),
  };

  return isSafeAssetMetadata(asset) ? asset : null;
}

export type SafeAssetResponse = Omit<Asset, 'storagePath' | 'bucket'>;

export function toSafeAssetResponse(asset: Asset): SafeAssetResponse {
  return {
    id: asset.id,
    kind: asset.kind,
    mime: asset.mime,
    sizeBytes: asset.sizeBytes,
    width: asset.width,
    height: asset.height,
    alt: asset.alt,
    caption: asset.caption,
    title: asset.title,
    isPublic: asset.isPublic,
    createdAt: asset.createdAt,
  };
}

export interface AssetReferences {
  members: number;
  researchFile: number;
  researchCover: number;
  documentation: number;
  documentationImagePath: number;
  storageReferences: number;
  total: number;
}

function requiredReferenceRows(value: unknown): Array<{ id: string }> {
  if (!Array.isArray(value)) throw new Error('Reference check failed');
  for (const reference of value) {
    if (typeof reference !== 'object' || reference === null || typeof (reference as { id?: unknown }).id !== 'string') {
      throw new Error('Reference check failed');
    }
  }
  return value as Array<{ id: string }>;
}

function referenceIds(value: unknown): string[] {
  return requiredReferenceRows(value).map((reference) => reference.id);
}

function isReferenceToOtherAsset(value: unknown, assetId: string): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const referenceId = (value as { id?: unknown }).id;
  return typeof referenceId === 'string' && referenceId.toLowerCase() !== assetId.toLowerCase();
}

export async function findAssetReferences(
  supabase: SupabaseClient,
  assetId: string,
  storagePath?: string,
): Promise<AssetReferences> {
  const memberResult = await supabase.from('members').select('id').eq('photo_asset_id', assetId);
  if (memberResult.error) throw new Error('Reference check failed');
  const memberRows = requiredReferenceRows(memberResult.data);
  const researchFileResult = await supabase.from('research').select('id').eq('file_asset_id', assetId);
  if (researchFileResult.error) throw new Error('Reference check failed');
  const researchFileRows = requiredReferenceRows(researchFileResult.data);
  const researchCoverResult = await supabase.from('research').select('id').eq('cover_asset_id', assetId);
  if (researchCoverResult.error) throw new Error('Reference check failed');
  const researchCoverRows = requiredReferenceRows(researchCoverResult.data);
  const documentationResult = await supabase.from('documentation').select('id').eq('image_asset_id', assetId);
  if (documentationResult.error) throw new Error('Reference check failed');
  const documentationReferences = new Set(referenceIds(documentationResult.data));
  let documentationImagePath = 0;
  let storageReferences = 0;
  if (storagePath) {
    const documentationPathResult = await supabase.from('documentation').select('id').eq('image_path', storagePath);
    if (documentationPathResult.error) throw new Error('Reference check failed');
    const documentationImagePathIds = referenceIds(documentationPathResult.data);
    documentationImagePath = documentationImagePathIds.length;
    for (const referenceId of documentationImagePathIds) documentationReferences.add(referenceId);
    const storageResult = await supabase.from('assets').select('id').eq('storage_path', storagePath);
    if (storageResult.error) throw new Error('Reference check failed');
    const aliases = requiredReferenceRows(storageResult.data);
    storageReferences = aliases.filter((reference) => isReferenceToOtherAsset(reference, assetId)).length;
  }

  const references = {
    members: memberRows.length,
    researchFile: researchFileRows.length,
    researchCover: researchCoverRows.length,
    documentation: documentationReferences.size,
    storageReferences,
  };
  return {
    ...references,
    documentationImagePath,
    total: Object.values(references).reduce((sum, count) => sum + count, 0),
  };
}

async function hasPublishedReference(supabase: SupabaseClient, assetId: string): Promise<boolean> {
  const member = await supabase
    .from('members')
    .select('id')
    .eq('photo_asset_id', assetId)
    .eq('status', 'published')
    .limit(1)
    .maybeSingle();
  if (member.error) throw new Error('Reference check failed');
  if (member.data) return true;

  const research = await supabase
    .from('research')
    .select('id')
    .eq('status', 'published')
    .or(`file_asset_id.eq.${assetId},cover_asset_id.eq.${assetId}`)
    .limit(1)
    .maybeSingle();
  if (research.error) throw new Error('Reference check failed');
  if (research.data) return true;

  const documentation = await supabase
    .from('documentation')
    .select('id')
    .eq('image_asset_id', assetId)
    .eq('status', 'published')
    .limit(1)
    .maybeSingle();
  if (documentation.error) throw new Error('Reference check failed');
  if (documentation.data) return true;

  return false;
}

function safeResponseHeaders(contentType: string): HeadersInit {
  return {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'Content-Disposition': 'inline',
  };
}

/** Serve only verified safe assets; no raw public dir + no signed URL returned. */
export async function serveAsset(
  supabase: SupabaseClient,
  assetId: string,
  options: { isAdmin?: boolean; fetchImpl?: typeof fetch } = {},
): Promise<Response | null> {
  try {
    if (!UUID_PATTERN.test(assetId)) return null;
    const { data, error } = await supabase
      .from('assets')
      .select(ASSET_SELECT)
      .eq('id', assetId)
      .maybeSingle();
    if (error || !data) return null;

    const asset = parseAsset(data);
    if (!asset) return null;

    if (!options.isAdmin) {
      if (!asset.isPublic) return null;
      if (!(await hasPublishedReference(supabase, asset.id))) return null;
    }

    const { data: signed, error: signedError } = await supabase.storage
      .from(asset.bucket)
      .createSignedUrl(asset.storagePath, SIGNED_URL_EXPIRES_IN);
    const signedUrl = signed?.signedUrl;
    if (signedError || !signedUrl) return null;

    const upstream = await (options.fetchImpl ?? fetch)(signedUrl, { cache: 'no-store' });
    if (!upstream.ok || !upstream.body) return null;

    return new Response(upstream.body, {
      status: 200,
      headers: safeResponseHeaders(asset.mime),
    });
  } catch {
    return null;
  }
}

export const ASSET_SELECT = 'id,kind,mime,size_bytes,storage_path,bucket,alt,caption,title,is_public,width,height,created_at';
