import type { SupabaseClient } from '@supabase/supabase-js';
import { ASSET_SELECT, parseAsset } from './assets.ts';
import { CONTENT_FIELDS, CONTENT_TABLES, isContentId, isPlainText, parseContentInput, type ContentSection } from './editorial-validation.ts';
import { seedMembers, seedResearch, seedDocumentation } from './seed.ts';

interface PublicAsset { id: string; kind: string; alt: string; isPublic: boolean }
type AssetMap = Map<string, PublicAsset>;
export interface MemberCard { id: string; name: string; role: string; photo: { id: string; alt: string } | null }
export interface ResearchCard {
  id: string; category: string; date: string; title: string; description: string;
  author: string; actionLabel: string; href: string | null; cover: { id: string; alt: string } | null;
  articleHref: string | null;
}
export interface DocumentationCard { id: string; src: string; alt: string; caption: string | null }
function safeInput(section: ContentSection, value: unknown) {
  if (!value || typeof value !== 'object') throw new Error('Invalid public record');
  const row = value as Record<string, unknown>;
  const input = parseContentInput(section, Object.fromEntries(CONTENT_FIELDS[section].map((key) => [key, row[key]])));
  if (!input || !isContentId(row.id) || row.status !== 'published') throw new Error('Invalid public record');
  return { id: row.id, input };
}
function imageReference(id: unknown, assets: AssetMap) {
  const asset = typeof id === 'string' ? assets.get(id) : null;
  return asset?.kind === 'image' && asset.isPublic && isPlainText(asset.alt, 500) ? { id: asset.id, alt: asset.alt } : null;
}
export function projectMember(value: unknown, assets: AssetMap): MemberCard {
  const { id, input } = safeInput('pengurus', value);
  return { id, name: String(input.name), role: String(input.role), photo: imageReference(input.photo_asset_id, assets) };
}
export function projectResearch(value: unknown, assets: AssetMap): ResearchCard {
  const { id, input } = safeInput('riset', value);
  const file = typeof input.file_asset_id === 'string' ? assets.get(input.file_asset_id) : null;
  const href = file?.isPublic && ['pdf', 'slide', 'document'].includes(file.kind) ? `/api/assets/${file.id}` : input.link_url;
  return { id, category: String(input.category), date: String(input.date), title: String(input.title),
    description: String(input.description), author: String(input.author), actionLabel: String(input.action_label),
    href: typeof href === 'string' ? href : null, articleHref: `/publikasi/${id}`, cover: imageReference(input.cover_asset_id, assets) };
}
export function projectDocumentation(value: unknown, assets: AssetMap): DocumentationCard | null {
  const { id, input } = safeInput('dokumentasi', value);
  const image = imageReference(input.image_asset_id, assets);
  if (input.image_asset_id && !image) return null;
  return { id, src: image ? `/api/assets/${image.id}` : String(input.image_path), alt: String(input.alt), caption: input.caption as string | null };
}

export const staticMembers = (): MemberCard[] => seedMembers.map((row) => ({ id: row.id, name: row.name, role: row.role, photo: null }));
export const staticResearch = (): ResearchCard[] => seedResearch.map((row) => ({
  id: row.id, category: row.category, date: row.date, title: row.title, description: row.description,
  author: row.author, actionLabel: row.actionLabel, href: null, articleHref: null, cover: null,
}));
export const staticDocumentation = (): DocumentationCard[] => seedDocumentation.map((row) => ({
  id: row.id, src: row.imagePath!, alt: row.alt, caption: row.caption,
}));
export interface PublicContent { members: MemberCard[]; research: ResearchCard[]; documentation: DocumentationCard[] }

/** No timestamps, ownership, private paths or draft rows leave this boundary. */
export async function readPublicContent(client: SupabaseClient, section: ContentSection) {
  const fields = CONTENT_FIELDS[section].filter((field) => field !== 'article_body');
  const { data, error } = await client.from(CONTENT_TABLES[section])
    .select(`id,${fields.join(',')}`).eq('status', 'published').order('sort_order').order('id');
  if (error || !Array.isArray(data)) throw new Error('Source unavailable');
  const rows = data.map((value: unknown) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid public row');
    return value as Record<string, unknown>;
  }).filter((row) => row.status === 'published');
  const ids = [...new Set(rows.flatMap((row) => Object.entries(row)
    .filter(([key, value]) => key.endsWith('_asset_id') && typeof value === 'string')
    .map(([, value]) => String(value))))];
  const assets: AssetMap = new Map();
  if (ids.length) {
    const result = await client.from('assets').select(ASSET_SELECT).in('id', ids);
    if (result.error || !Array.isArray(result.data)) throw new Error('Media unavailable');
    for (const value of result.data) {
      const asset = parseAsset(value);
      if (asset?.isPublic) assets.set(asset.id, { id: asset.id, kind: asset.kind, alt: asset.alt, isPublic: true });
    }
  }
  return { rows, assets };
}

export async function getPublicContent(): Promise<PublicContent> {
  const fallback = { members: staticMembers(), research: staticResearch(), documentation: staticDocumentation() };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return fallback;
  const { createClient } = await import('@supabase/supabase-js');
  let client: SupabaseClient;
  try {
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(4000) }) },
    });
  } catch {
    console.warn('Published content source unavailable; using static examples.');
    return fallback;
  }
  function unavailable<T>(section: ContentSection, value: T): T {
    console.warn(`Published ${section} source unavailable; using static examples.`);
    return value;
  }
  const [members, research, documentation] = await Promise.all([
    readPublicContent(client, 'pengurus').then(({ rows, assets }) => rows.map((row) => projectMember(row, assets))).catch(() => unavailable('pengurus', fallback.members)),
    readPublicContent(client, 'riset').then(({ rows, assets }) => rows.map((row) => projectResearch(row, assets))).catch(() => unavailable('riset', fallback.research)),
    readPublicContent(client, 'dokumentasi').then(({ rows, assets }) => rows.map((row) => projectDocumentation(row, assets)).filter((row): row is DocumentationCard => row !== null)).catch(() => unavailable('dokumentasi', fallback.documentation)),
  ]);
  return { members, research, documentation };
}
