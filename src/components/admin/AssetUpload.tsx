'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { AssetKind } from '@/lib/admin/contracts';
import type { SafeAssetResponse } from '@/lib/admin/assets';
import { ASSET_UPLOAD_ACCEPT } from '@/lib/admin/asset-validation';

export interface AssetUploadProps {
  kind: AssetKind;
  label: string;
  assetId?: string | null;
  initialAlt?: string;
  initialCaption?: string;
  initialTitle?: string;
  acceptedTypeHints?: string;
  onChange?: (asset: SafeAssetResponse | null) => void;
}

function errorMessage(body: unknown, fallback: string): string {
  if (typeof body !== 'object' || body === null) return fallback;
  const message = (body as { error?: unknown }).error;
  return typeof message === 'string' && message.trim().length > 0 ? message : fallback;
}

export function AssetUpload({
  kind,
  label,
  assetId,
  initialAlt = '',
  initialCaption = '',
  initialTitle = '',
  acceptedTypeHints,
  onChange,
}: AssetUploadProps) {
  const idPrefix = useId();
  const fileId = `${idPrefix}-file`;
  const altId = `${idPrefix}-alt`;
  const captionId = `${idPrefix}-caption`;
  const titleId = `${idPrefix}-title`;
  const fileRef = useRef<HTMLInputElement>(null);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);
  const [internalAssetId, setInternalAssetId] = useState<string | null>(assetId ?? null);
  const [alt, setAlt] = useState(initialAlt);
  const [caption, setCaption] = useState(initialCaption);
  const [title, setTitle] = useState(initialTitle);
  const [selectedFileName, setSelectedFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (confirmDelete) confirmButtonRef.current?.focus();
  }, [confirmDelete]);

  async function handleUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError('File wajib diunggah.');
      setStatus('');
      return;
    }
    if (!alt.trim()) {
      setError('Alt text wajib diisi.');
      setStatus('');
      return;
    }

    setBusy(true);
    setError('');
    setStatus('');
    const replacing = currentAssetId !== null;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('alt', alt.trim());
    if (caption.trim()) formData.append('caption', caption.trim());
    if (title.trim()) formData.append('title', title.trim());
    if (!replacing) formData.append('kind', kind);

    try {
      const response = await fetch(replacing ? `/api/admin/assets/${currentAssetId}` : '/api/admin/assets', {
        method: replacing ? 'PUT' : 'POST',
        body: formData,
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(body, replacing ? 'Asset replacement failed.' : 'Asset upload failed.'));
      const uploaded = body as SafeAssetResponse;
      setInternalAssetId(uploaded.id);
      setStatus(replacing ? 'Asset berhasil diganti.' : 'Asset berhasil diunggah.');
      if (fileRef.current) fileRef.current.value = '';
      setSelectedFileName('');
      onChange?.(uploaded);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Asset upload failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (busy || !currentAssetId) return;
    setConfirmDelete(false);
    setBusy(true);
    setError('');
    setStatus('');
    try {
      const response = await fetch(`/api/admin/assets/${currentAssetId}`, { method: 'DELETE' });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(body, 'Asset deletion failed.'));
      setInternalAssetId(null);
      setStatus('Asset berhasil dihapus.');
      onChange?.(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Asset deletion failed.');
    } finally {
      setBusy(false);
    }
  }

  function cancelDelete() {
    setConfirmDelete(false);
    deleteButtonRef.current?.focus();
  }

  const currentAssetId = assetId === undefined ? internalAssetId : assetId;
  const replacing = currentAssetId !== null;
  const accepted = acceptedTypeHints ?? ASSET_UPLOAD_ACCEPT[kind];
  const acceptedDescriptionId = `${idPrefix}-accepted`;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-4" aria-labelledby={`${idPrefix}-heading`}>
      <p id={`${idPrefix}-heading`} className="text-sm font-semibold text-slate-950">{label}</p>
      <form onSubmit={handleUpload} className="mt-4 space-y-3" noValidate={false}>
        <div>
          <label htmlFor={fileId} className="block text-sm font-medium text-slate-800">
            {replacing ? 'Ganti aset' : 'File aset'}
          </label>
          <input
            ref={fileRef}
            id={fileId}
            name="file"
            type="file"
            required
            accept={accepted}
            aria-describedby={acceptedDescriptionId}
            disabled={busy}
            className="mt-1 block w-full text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:text-sm file:font-medium file:text-slate-800 hover:file:bg-slate-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
            onChange={(event) => {
              setSelectedFileName(event.currentTarget.files?.[0]?.name ?? '');
              setError('');
              setStatus('');
            }}
          />
          <p id={acceptedDescriptionId} className="mt-1 text-xs text-slate-500">
            Tipe yang didukung: {accepted}. Ukuran dan validasi konten diperiksa server.
          </p>
          {selectedFileName ? <p className="mt-1 text-xs text-slate-600">File dipilih: {selectedFileName}</p> : null}
        </div>
        <div>
          <label htmlFor={altId} className="block text-sm font-medium text-slate-800">Alt text wajib</label>
          <input
            id={altId}
            name="alt"
            type="text"
            required
            maxLength={500}
            value={alt}
            disabled={busy}
            onChange={(event) => setAlt(event.currentTarget.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          />
        </div>
        <div>
          <label htmlFor={captionId} className="block text-sm font-medium text-slate-800">Keterangan opsional</label>
          <textarea
            id={captionId}
            name="caption"
            maxLength={1000}
            value={caption}
            disabled={busy}
            onChange={(event) => setCaption(event.currentTarget.value)}
            className="mt-1 block min-h-20 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          />
        </div>
        <div>
          <label htmlFor={titleId} className="block text-sm font-medium text-slate-800">Judul opsional</label>
          <input
            id={titleId}
            name="title"
            type="text"
            maxLength={255}
            value={title}
            disabled={busy}
            onChange={(event) => setTitle(event.currentTarget.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={busy}
            className="rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60"
          >
            {busy ? 'Memproses…' : replacing ? 'Ganti aset' : 'Upload aset'}
          </button>
          {replacing ? (
            <button
              ref={deleteButtonRef}
              type="button"
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
              className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
            >
              Hapus aset
            </button>
          ) : null}
        </div>
      </form>

      {confirmDelete ? (
        <div
          role="alertdialog"
          aria-modal="false"
          aria-labelledby={`${idPrefix}-confirm-title`}
          aria-describedby={`${idPrefix}-confirm-description`}
          className="mt-4 rounded-md border border-red-300 bg-red-50 p-3"
          onKeyDown={(event) => {
            if (event.key === 'Escape') cancelDelete();
          }}
        >
          <p id={`${idPrefix}-confirm-title`} className="text-sm font-semibold text-red-950">Hapus aset permanen?</p>
          <p id={`${idPrefix}-confirm-description`} className="mt-1 text-sm text-red-900">
            Server menolak hapus kalau aset masih direferensikan. Aset tidak terpakai akan dihapus dari penyimpanan + metadata.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              ref={confirmButtonRef}
              type="button"
              disabled={busy}
              onClick={handleDelete}
              className="rounded-md bg-red-700 px-3 py-2 text-sm font-medium text-white hover:bg-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
            >
              Hapus permanen
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={cancelDelete}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-60"
            >
              Batal
            </button>
          </div>
        </div>
      ) : null}

      {error ? <p role="alert" className="text-sm text-red-700">{error}</p> : null}
      {status ? <p role="status" className="text-sm text-emerald-700">{status}</p> : null}
    </section>
  );
}
