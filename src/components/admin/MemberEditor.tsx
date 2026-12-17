'use client';

import { useState } from 'react';
import type { ContentRecord, ContentResult } from '@/lib/admin/editorial-records';
import type { SafeAssetResponse } from '@/lib/admin/assets';
import { ContentAssetField } from './ContentAssetField';
import { ContentSaveForm, TextField } from './EditorialForms';

export function MemberEditor({ record, assets, onResult }: {
  record?: ContentRecord; assets: SafeAssetResponse[]; onResult: (result: ContentResult) => void;
}) {
  const [photo, setPhoto] = useState<string | null>(record?.input.photo_asset_id as string | null ?? null);
  return <>
    <ContentAssetField context={record?.id ?? 'baru'} label="Foto pengurus" value={photo} assets={assets} onChange={(asset) => setPhoto(asset?.id ?? null)} />
    <ContentSaveForm section="pengurus" record={record} onResult={onResult}>
      <TextField name="name" label="Nama pengurus" max={255} value={record?.input.name} />
      <TextField name="role" label="Jabatan" max={255} value={record?.input.role} />
      <input name="photo_asset_id" type="hidden" value={photo ?? ''} />
    </ContentSaveForm>
  </>;
}
