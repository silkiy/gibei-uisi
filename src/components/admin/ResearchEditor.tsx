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
      <TextField name="article_body" label="Isi artikel (opsional)" max={100000} multiline optional value={record?.input.article_body} />
      <p className="text-sm text-slate-600">Maksimal 50.000 karakter. Pisahkan paragraf dengan baris kosong. Isi ditampilkan sebagai teks, bukan HTML atau Markdown. Ringkasan tetap ditulis pada Deskripsi.</p>
      <TextField name="author" label="Penulis" max={255} value={record?.input.author} />
      <TextField name="action_label" label="Label tombol" max={120} value={record?.input.action_label ?? 'Baca riset'} />
      <p className="text-sm text-slate-600">Label tombol digunakan untuk lampiran atau sumber di halaman detail. Kartu beranda selalu memakai “Baca selengkapnya”.</p>
      <TextField name="link_url" label="Tautan HTTPS (opsional)" max={2048} type="url" optional value={record?.input.link_url} />
      <p className="text-sm text-slate-600">Pilih file atau tautan HTTPS, bukan keduanya. Jika keduanya kosong, bagian lampiran dan sumber tidak ditampilkan; artikel tetap dapat dibaca. Disclaimer edukasi tetap tampil.</p>
      <input type="hidden" name="file_asset_id" value={file ?? ''} />
      <input type="hidden" name="cover_asset_id" value={cover ?? ''} />
    </ContentSaveForm>
  </>;
}
