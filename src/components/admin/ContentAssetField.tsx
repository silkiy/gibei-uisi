'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { AssetUpload } from './AssetUpload';
import type { AssetKind } from '@/lib/admin/contracts';
import type { SafeAssetResponse } from '@/lib/admin/assets';

export function ContentAssetField({ label, value, assets, file = false, context, onChange }: {
  label: string; value: string | null; assets: SafeAssetResponse[]; file?: boolean; context: string;
  onChange: (asset: SafeAssetResponse | null) => void;
}) {
  const id = useId();
  const [uploaded, setUploaded] = useState<SafeAssetResponse | null>(null);
  const [newKind, setNewKind] = useState<AssetKind>(file ? 'pdf' : 'image');
  const [selectionVersion, setSelectionVersion] = useState(0);
  const latestSelection = useRef(0);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const choices = assets.filter((asset) => file ? asset.kind !== 'image' : asset.kind === 'image');
  const selected = uploaded?.id === value ? uploaded : choices.find((asset) => asset.id === value);
  const kind = selected?.kind ?? newKind;
  function change(asset: SafeAssetResponse | null) {
    latestSelection.current += 1;
    setSelectionVersion(latestSelection.current);
    setUploaded(asset);
    onChange(asset);
  }
  function completed(asset: SafeAssetResponse | null) {
    // A remounted upload widget may still finish an older HTTP request.
    if (!mounted.current || latestSelection.current !== selectionVersion) return;
    setUploaded(asset);
    onChange(asset);
  }
  return (
    <div className="admin-asset-field min-w-0 rounded-md border border-slate-300 p-3 [overflow-wrap:anywhere]">
      <label htmlFor={id} className="block text-sm font-semibold">{label}</label>
      <select id={id} value={value ?? ''} onChange={(event) => change(choices.find((asset) => asset.id === event.target.value) ?? (uploaded?.id === event.target.value ? uploaded : null))}
        className="w-full min-w-0 rounded-md border border-slate-400 bg-white px-3 py-2 text-sm">
        <option value="">Tidak dipasang</option>
        {choices.map((asset) => <option key={asset.id} value={asset.id}>{asset.title || asset.alt || asset.id} · {asset.kind}</option>)}
        {uploaded && !choices.some((asset) => asset.id === uploaded.id) && <option value={uploaded.id}>{uploaded.title || uploaded.alt || uploaded.id}</option>}
      </select>
      <p className="text-xs text-slate-600">Upload/ganti aset tersimpan langsung. Pilihan atau pelepasan referensi baru berlaku setelah simpan konten. Hapus aset ditolak selama masih dipakai.</p>
      {value && <button type="button" className="rounded-md border border-slate-400 px-3 py-2 text-sm" onClick={() => change(null)}>Lepaskan {label.toLowerCase()}</button>}
      {file && !value && <label className="block text-sm">Jenis unggahan
        <select value={newKind} onChange={(event) => {
          latestSelection.current += 1;
          setSelectionVersion(latestSelection.current);
          setNewKind(event.target.value as AssetKind);
        }} className="ml-2 rounded-md border border-slate-400 bg-white p-2">
          <option value="pdf">PDF</option><option value="slide">Slide PPT/PPTX</option><option value="document">Dokumen DOC/DOCX/TXT</option>
        </select>
      </label>}
      <AssetUpload key={`${kind}-${value ?? 'new'}`} kind={kind} label={`Unggah / ganti ${label.toLowerCase()} — ${context}`}
        assetId={value} initialAlt={selected?.alt ?? ''} initialCaption={selected?.caption ?? ''} initialTitle={selected?.title ?? ''}
        onChange={completed} />
    </div>
  );
}
