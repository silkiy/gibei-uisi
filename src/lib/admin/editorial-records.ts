import type { SupabaseClient } from '@supabase/supabase-js';
import { ASSET_SELECT, parseAsset } from './assets.ts';
import {
  CONTENT_FIELDS, CONTENT_TABLES, isContentId, isContentSection, isPlainText,
  parseContentInput, type ContentInput, type ContentSection,
} from './editorial-validation.ts';

export interface ContentResult { ok: boolean; message: string }
export interface ContentRecord { id: string; version: string; input: ContentInput }
export function projectContentRecord(section: ContentSection, value: unknown): ContentRecord {
  if (!value || typeof value !== 'object') throw new Error('Invalid record');
  const row = value as Record<string, unknown>;
  const input = parseContentInput(section, Object.fromEntries(CONTENT_FIELDS[section].map((key) => [key, row[key]])));
  if (!input || !isContentId(row.id) || typeof row.updated_at !== 'string' ||
      !Number.isFinite(Date.parse(row.updated_at))) throw new Error('Invalid record');
  return { id: row.id, version: row.updated_at, input };
}
export function contentLabel(record: ContentRecord): string {
  return String(record.input.name ?? record.input.title ?? record.input.alt);
}

async function validAssetReferences(client: SupabaseClient, section: ContentSection, input: ContentInput): Promise<boolean> {
  const references = section === 'pengurus' ? [['photo_asset_id', true]] as const :
    section === 'riset' ? [['file_asset_id', false], ['cover_asset_id', true]] as const :
      [['image_asset_id', true]] as const;
  for (const [field, image] of references) {
    const id = input[field];
    if (!id) continue;
    const { data, error } = await client.from('assets').select(ASSET_SELECT).eq('id', id).maybeSingle();
    const asset = parseAsset(data);
    if (error || !asset || asset.id.toLowerCase() !== id ||
        (image ? asset.kind !== 'image' || !isPlainText(asset.alt, 500) : asset.kind === 'image') ||
        (input.status === 'published' && !asset.isPublic)) return false;
  }
  return true;
}

export async function mutateContent(
  section: ContentSection,
  mutation: { operation: 'create' | 'update' | 'delete'; input?: unknown; id?: string; version?: string },
  deps: { client: SupabaseClient; authorize: () => Promise<unknown>; revalidate: (path: string) => void },
): Promise<ContentResult> {
  try { await deps.authorize(); } catch { return { ok: false, message: 'Akses ditolak. Silakan login sebagai admin.' }; }
  const { operation, id, version } = mutation;
  if (!isContentSection(section) || !['create', 'update', 'delete'].includes(operation) ||
      (operation !== 'create' && (!isContentId(id) || typeof version !== 'string' ||
        version.length > 64 || !Number.isFinite(Date.parse(version))))) {
    return { ok: false, message: 'Permintaan tidak valid. Muat ulang halaman.' };
  }
  const input = operation === 'delete' ? null : parseContentInput(section, mutation.input);
  if (operation !== 'delete' && (!input || (section === 'dokumentasi' && operation === 'create' && !input.image_asset_id))) {
    return { ok: false, message: 'Periksa isian, tanggal, tujuan tautan, dan gambar wajib. Konten baru dokumentasi memerlukan unggahan.' };
  }
  let changedId = id;
  try {
    if (input && !await validAssetReferences(deps.client, section, input)) {
      return { ok: false, message: 'Aset tidak tersedia, jenis tidak sesuai, alt kosong, atau belum dapat diterbitkan.' };
    }
    const table = deps.client.from(CONTENT_TABLES[section]);
    const prefix = section === 'pengurus' ? 'mem' : section === 'riset' ? 'res' : 'doc';
    const query = operation === 'create' ? table.insert({ ...input, id: `${prefix}-${crypto.randomUUID()}` }) :
      (operation === 'update' ? table.update(input!) : table.delete()).eq('id', id!).eq('updated_at', version!);
    const { data, error } = await query.select('id').maybeSingle();
    if (error) return { ok: false, message: 'Perubahan gagal disimpan. Silakan coba lagi.' };
    if (!data) return { ok: false, message: 'Data sudah berubah atau dihapus. Muat ulang halaman sebelum mencoba lagi.' };
    changedId = data.id;
  } catch { return { ok: false, message: 'Perubahan gagal disimpan. Silakan coba lagi.' }; }
  try {
    deps.revalidate('/');
    deps.revalidate(`/admin/${section}`);
    if (section === 'riset' && isContentId(changedId)) deps.revalidate(`/publikasi/${changedId}`);
  } catch { return { ok: true, message: 'Perubahan tersimpan, tetapi penyegaran belum selesai. Muat ulang halaman.' }; }
  return { ok: true, message: operation === 'delete' ? 'Konten dihapus.' : 'Konten tersimpan.' };
}
