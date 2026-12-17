import type { SupabaseClient } from '@supabase/supabase-js';
import { ASSET_SELECT, parseAsset } from './assets.ts';
import { CONTENT_FIELDS, isContentId, parseContentInput } from './editorial-validation.ts';
import { projectResearch, type ResearchCard } from './public-content.ts';

export interface ResearchArticle extends ResearchCard { body: string | null }
export type ArticleResult = { kind: 'found'; article: ResearchArticle } | { kind: 'missing' } | { kind: 'unavailable' };

/** The caller must use an anonymous client, never the administrator's session. */
export async function readResearchArticle(client: SupabaseClient, id: string): Promise<ArticleResult> {
  if (!isContentId(id)) return { kind: 'missing' };
  try {
    const { data, error } = await client.from('research').select(`id,${CONTENT_FIELDS.riset.join(',')}`)
      .eq('id', id).eq('status', 'published').maybeSingle();
    if (error) return { kind: 'unavailable' };
    if (!data) return { kind: 'missing' };
    const value: unknown = data;
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return { kind: 'unavailable' };
    const row = value as Record<string, unknown>;
    if (row.status !== 'published') return { kind: 'missing' };
    if (row.id !== id) return { kind: 'unavailable' };
    const input = parseContentInput('riset', Object.fromEntries(CONTENT_FIELDS.riset.map((key) => [key, row[key]])));
    if (!input) return { kind: 'unavailable' };
    const ids = [input.cover_asset_id, input.file_asset_id].filter((value): value is string => typeof value === 'string');
    const assets = new Map<string, { id: string; kind: string; alt: string; isPublic: boolean }>();
    if (ids.length) {
      const result = await client.from('assets').select(ASSET_SELECT).in('id', ids);
      if (result.error || !Array.isArray(result.data)) return { kind: 'unavailable' };
      for (const value of result.data) {
        const asset = parseAsset(value);
        if (asset?.isPublic) assets.set(asset.id, { id: asset.id, kind: asset.kind, alt: asset.alt, isPublic: true });
      }
    }
    return { kind: 'found', article: { ...projectResearch(row, assets), body: input.article_body as string | null } };
  } catch { return { kind: 'unavailable' }; }
}

export async function getResearchArticle(id: string): Promise<ArticleResult> {
  if (!isContentId(id)) return { kind: 'missing' };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return { kind: 'unavailable' };
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(4000) }) },
    });
    return readResearchArticle(client, id);
  } catch { return { kind: 'unavailable' }; }
}
