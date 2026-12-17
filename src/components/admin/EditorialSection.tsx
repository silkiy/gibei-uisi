import { createSupabaseServerClient } from '@/lib/supabase/server';
import { CONTENT_FIELDS, CONTENT_TABLES, type ContentSection } from '@/lib/admin/editorial-validation';
import { projectContentRecord, type ContentRecord } from '@/lib/admin/editorial-records';
import { ASSET_SELECT, parseAsset, toSafeAssetResponse, type SafeAssetResponse } from '@/lib/admin/assets';
import { EditorialAdmin } from './EditorialAdmin';

export async function EditorialSection({ section }: { section: ContentSection }) {
  let result: { records: ContentRecord[]; assets: SafeAssetResponse[] } | null = null;
  try {
    const client = await createSupabaseServerClient();
    const [content, media] = await Promise.all([
      client.from(CONTENT_TABLES[section]).select(`id,updated_at,${CONTENT_FIELDS[section].join(',')}`).order('sort_order').order('id'),
      client.from('assets').select(ASSET_SELECT).order('created_at', { ascending: false }),
    ]);
    if (content.error || media.error || !content.data || !media.data) throw new Error('Unavailable');
    const records = content.data.map((row) => projectContentRecord(section, row));
    const assets = media.data.map(parseAsset).filter((asset) => asset !== null).map(toSafeAssetResponse);
    result = { records, assets };
  } catch { /* Read failures must not masquerade as an empty content list. */ }
  return result ? <EditorialAdmin section={section} {...result} /> :
    <p role="alert" className="mt-4 text-red-800">Konten atau daftar aset tidak dapat dimuat. Muat ulang halaman untuk mencoba lagi.</p>;
}
