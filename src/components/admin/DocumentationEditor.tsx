'use client';

import { useState } from 'react';
import type { ContentRecord, ContentResult } from '@/lib/admin/editorial-records';
import type { SafeAssetResponse } from '@/lib/admin/assets';
import { ContentAssetField } from './ContentAssetField';
import { ContentSaveForm, TextField } from './EditorialForms';

export function DocumentationEditor({ record, assets, onResult }: {
  record?: ContentRecord; assets: SafeAssetResponse[]; onResult: (result: ContentResult) => void;
}) {
  const [image, setImage] = useState<string | null>(record?.input.image_asset_id as string | null ?? null);
  const legacyPath = record?.input.image_path as string | null ?? null;
  return <>
    <ContentAssetField context={record?.id ?? 'baru'} label="Gambar dokumentasi" value={image} assets={assets} onChange={(asset) => setImage(asset?.id ?? null)} />
    {legacyPath && !image && <p className="my-3 text-sm text-slate-600">Menggunakan gambar statis lama: {legacyPath}. Unggah atau pilih gambar untuk menggantinya.</p>}
    <ContentSaveForm section="dokumentasi" record={record} onResult={onResult}>
      <TextField name="alt" label="Alt gambar dokumentasi" max={500} value={record?.input.alt} />
      <TextField name="caption" label="Caption (opsional)" max={1000} multiline optional value={record?.input.caption} />
      <p className="text-sm text-slate-600">Dokumentasi baru wajib memakai gambar unggahan dan alt informatif. Ini arsip foto, bukan formulir event.</p>
      <input type="hidden" name="image_asset_id" value={image ?? ''} />
      <input type="hidden" name="image_path" value={image ? '' : legacyPath ?? ''} />
    </ContentSaveForm>
  </>;
}
