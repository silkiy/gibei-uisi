'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import type { AssetKind } from '@/lib/admin/contracts';
import type { SafeAssetResponse } from '@/lib/admin/assets';
import { ASSET_UPLOAD_ACCEPT } from '@/lib/admin/asset-validation';
import { uploadAssetDirect } from '@/lib/admin/direct-upload';

const ASSET_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

function bodyRecord(body: unknown): Record<string, unknown> {
  return typeof body === 'object' && body !== null ? body as Record<string, unknown> : {};
}

function assetUrl(assetId: string): string {
  return `/api/admin/assets/${encodeURIComponent(assetId.toLowerCase())}`;
}

function safeAsset(value: unknown): SafeAssetResponse | null {
  if (typeof value !== 'object' || value === null) return null;
  const id = (value as { id?: unknown }).id;
  return typeof id === 'string' && ASSET_ID_PATTERN.test(id) ? value as SafeAssetResponse : null;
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
  const requestRef = useRef<{ file: File; fingerprint: string; key: string } | null>(null);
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
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteKind, setConfirmDeleteKind] = useState<AssetKind | null>(null);

  const rawCurrentAssetId = assetId === undefined ? internalAssetId : assetId;
  const currentAssetId = typeof rawCurrentAssetId === 'string' ? rawCurrentAssetId.toLowerCase() : rawCurrentAssetId;
  const hasAssetId = typeof currentAssetId === 'string' && currentAssetId.length > 0;
  const validAssetId = typeof currentAssetId === 'string' && ASSET_ID_PATTERN.test(currentAssetId);
  const replacing = validAssetId;
  const currentAssetKey = `${kind}\u0000${currentAssetId ?? ''}`;
  const [previousAssetKey, setPreviousAssetKey] = useState(currentAssetKey);
  if (previousAssetKey !== currentAssetKey) {
    setPreviousAssetKey(currentAssetKey);
    setConfirmDeleteId(null);
    setConfirmDeleteKind(null);
  }
  const confirmDelete =
    confirmDeleteId !== null &&
    confirmDeleteId === currentAssetId &&
    confirmDeleteKind === kind &&
    validAssetId;
  const accepted = acceptedTypeHints ?? ASSET_UPLOAD_ACCEPT[kind];
  const acceptedDescriptionId = `${idPrefix}-accepted`;

  useEffect(() => {
    if (confirmDelete) confirmButtonRef.current?.focus();
  }, [confirmDelete]);

  async function notifyChange(asset: SafeAssetResponse | null, serverMessage = ''): Promise<void> {
    try {
      await onChange?.(asset);
    } catch {
      const consumerMessage = 'Operation succeeded but consumer notification failed.';
      setError(serverMessage ? `${serverMessage} ${consumerMessage}` : consumerMessage);
      setStatus('');
    }
  }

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
    if (hasAssetId && !replacing) {
      setError('Asset id is invalid.');
      setStatus('');
      return;
    }

    setBusy(true);
    setError('');
    setStatus('');
    const fingerprint = JSON.stringify([kind,currentAssetId,alt.trim(),caption.trim(),title.trim()]);
    if (requestRef.current?.file !== file || requestRef.current.fingerprint !== fingerprint) {
      requestRef.current = { file, fingerprint, key: crypto.randomUUID() };
    }

    let succeeded = false;
    let notifyAsset: SafeAssetResponse | null = null;
    try {
      const response = await uploadAssetDirect(file, { requestKey: requestRef.current.key, kind,
        assetId: replacing && currentAssetId ? currentAssetId : null, alt: alt.trim(),
        caption: caption.trim() || null, title: title.trim() || null }, {
        supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
        publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      });
      const body: unknown = await response.json().catch(() => null);
      const responseBody = bodyRecord(body);
      const operationName = replacing ? 'Asset replacement' : 'Asset upload';
      if (!response.ok) {
        const message = errorMessage(body, `${operationName} failed.`);
        if (responseBody.applied === true) {
          const uploaded = safeAsset(responseBody.asset);
          if (uploaded) {
            setInternalAssetId(uploaded.id);
            notifyAsset = uploaded;
          }
          const partialDetails = [
            replacing && responseBody.oldObjectRemoved === false ? 'old object cleanup incomplete.' : '',
            replacing && responseBody.revalidated === false ? 'revalidation incomplete.' : '',
            !replacing && responseBody.revalidated === false ? 'revalidation incomplete.' : '',
          ].filter(Boolean);
          const partialMessage = [message, ...partialDetails].join(' ');
          if (fileRef.current) fileRef.current.value = '';
          setSelectedFileName('');
          setStatus('');
          setError(partialMessage);
          succeeded = true; // server operation applied; response was not full success
          if (notifyAsset) await notifyChange(notifyAsset, partialMessage);
          return;
        }
        throw new Error(message);
      }
      const uploaded = safeAsset(responseBody);
      if (!uploaded) throw new Error(`${operationName} failed.`);
      setInternalAssetId(uploaded.id);
      setStatus(replacing ? 'Asset berhasil diganti.' : 'Asset berhasil diunggah.');
      if (fileRef.current) fileRef.current.value = '';
      setSelectedFileName('');
      succeeded = true;
      await notifyChange(uploaded);
    } catch (caught) {
      // Only failures thrown before server success reach this catch; `notifyChange` never rethrows.
      if (!succeeded) {
        setError(caught instanceof Error ? caught.message : replacing ? 'Asset replacement failed.' : 'Asset upload failed.');
        setStatus('');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(expectedId: string) {
    if (busy) return;
    if (!currentAssetId || currentAssetId !== expectedId || !ASSET_ID_PATTERN.test(expectedId) || confirmDeleteId !== expectedId || confirmDeleteKind !== kind) {
      setConfirmDeleteId(null);
      setConfirmDeleteKind(null);
      setError('Asset confirmation is no longer valid.');
      setStatus('');
      deleteButtonRef.current?.focus();
      return;
    }

    setConfirmDeleteId(null);
    setConfirmDeleteKind(null);
    setBusy(true);
    setError('');
    setStatus('');
    let succeeded = false;
    try {
      const response = await fetch(assetUrl(expectedId), { method: 'DELETE' });
      const body: unknown = await response.json().catch(() => null);
      const responseBody = bodyRecord(body);
      const message = errorMessage(body, 'Asset deletion failed.');
      if (!response.ok) {
        if (responseBody.metadataRemoved === true) {
          const partialDetails = [
            responseBody.objectRemoved === false ? 'object cleanup incomplete.' : '',
            responseBody.revalidated === false ? 'revalidation incomplete.' : '',
          ].filter(Boolean);
          const partialMessage = [message, ...partialDetails].join(' ');
          setInternalAssetId(null);
          setStatus('');
          setError(partialMessage);
          succeeded = true;
          await notifyChange(null, partialMessage);
          // Partial delete removed the trigger; restore keyboard focus after `busy` re-enables controls.
          window.requestAnimationFrame(() => fileRef.current?.focus());
          return;
        }
        throw new Error(message);
      }
      setInternalAssetId(null);
      setStatus('Asset berhasil dihapus.');
      succeeded = true;
      await notifyChange(null);
      window.requestAnimationFrame(() => fileRef.current?.focus());
    } catch (caught) {
      // `notifyChange` captures consumer failure without turning server success into server failure.
      if (!succeeded) {
        setError(caught instanceof Error ? caught.message : 'Asset deletion failed.');
        setStatus('');
      }
      window.requestAnimationFrame(() => deleteButtonRef.current?.focus());
    } finally {
      setBusy(false);
    }
  }

  function cancelDelete() {
    setConfirmDeleteId(null);
    setConfirmDeleteKind(null);
    window.requestAnimationFrame(() => deleteButtonRef.current?.focus());
  }

  return (
    <section className="admin-asset-upload rounded-lg border border-slate-200 bg-white p-4" aria-labelledby={`${idPrefix}-heading`}>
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
            aria-invalid={Boolean(error)}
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
          {hasAssetId && !replacing ? <p role="alert" className="mt-1 text-sm text-red-700">Asset id is invalid.</p> : null}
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
              onClick={() => {
                if (currentAssetId) {
                  setConfirmDeleteId(currentAssetId);
                  setConfirmDeleteKind(kind);
                }
              }}
              className="rounded-md border border-red-300 px-3 py-2 text-sm font-medium text-red-800 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 disabled:opacity-60"
            >
              Hapus aset
            </button>
          ) : null}
        </div>
      </form>

      {confirmDelete && confirmDeleteId ? (
        <div
          role="alertdialog"
          aria-modal="false"
          aria-labelledby={`${idPrefix}-confirm-title`}
          aria-describedby={`${idPrefix}-confirm-description`}
          className="mt-4 rounded-md border border-red-300 bg-red-50 p-3"
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              cancelDelete();
            }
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
              onClick={() => handleDelete(confirmDeleteId)}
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
