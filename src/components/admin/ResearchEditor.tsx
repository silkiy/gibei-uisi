'use client';

import { useState } from 'react';
import type { ContentRecord, ContentResult } from '@/lib/admin/editorial-records';
import type { SafeAssetResponse } from '@/lib/admin/assets';
import { ContentAssetField } from './ContentAssetField';
import { ContentSaveForm, TextField } from './EditorialForms';

export function ResearchEditor({ record, assets, onResult }: {
  record?: ContentRecord; assets: SafeAssetResponse[]; onResult: (result: ContentResult) => void;
}) {
  const [file, setFile] = useState<string | null>(record?.input.file_asset_id as string | null ?? null);
  const [cover, setCover] = useState<string | null>(record?.input.cover_asset_id as string | null ?? null);
  const context = record?.id ?? 'baru';
  return <>
    <ContentAssetField context={context} label="File riset" value={file} assets={assets} file onChange={(asset) => setFile(asset?.id ?? null)} />
    <ContentAssetField context={context} label="Sampul riset" value={cover} assets={assets} onChange={(asset) => setCover(asset?.id ?? null)} />
    <ContentSaveForm section="riset" record={record} onResult={onResult}>
      <TextField name="category" label="Kategori" max={120} value={record?.input.category} />
      <TextField name="date" label="Tanggal sumber" max={10} type="date" value={record?.input.date} />
      <TextField name="title" label="Judul riset" max={500} value={record?.input.title} />
      <TextField name="description" label="Deskripsi" max={4000} multiline value={record?.input.description} />
      <TextField name="author" label="Penulis" max={255} value={record?.input.author} />
      <TextField name="action_label" label="Label tombol" max={120} value={record?.input.action_label ?? 'Baca riset'} />
      <TextField name="link_url" label="Tautan HTTPS (opsional)" max={2048} type="url" optional value={record?.input.link_url} />
      <p className="text-sm text-slate-600">Pilih file atau tautan HTTPS, bukan keduanya. Kosongkan keduanya untuk tombol nonaktif. Disclaimer edukasi tetap tampil.</p>
      <input type="hidden" name="file_asset_id" value={file ?? ''} />
      <input type="hidden" name="cover_asset_id" value={cover ?? ''} />
    </ContentSaveForm>
  </>;
}
