'use client';

import { startTransition, useActionState, useId, useRef, useState, type ReactNode } from 'react';
import { saveContent, deleteContent } from '@/app/admin/(protected)/_actions/content';
import { contentLabel, type ContentRecord, type ContentResult } from '@/lib/admin/editorial-records';
import type { ContentSection } from '@/lib/admin/editorial-validation';

export const editorialControl = 'mt-1 w-full min-w-0 rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900';
const button = 'rounded-md border border-slate-400 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-50';
const initial: ContentResult = { ok: false, message: '' };

export function TextField({ name, label, max, value, multiline = false, optional = false, type = 'text' }: {
  name: string; label: string; max: number; value?: string | number | null; multiline?: boolean; optional?: boolean; type?: string;
}) {
  const id = useId();
  const props = { id, name, required: !optional, maxLength: max, defaultValue: value ?? '', className: editorialControl };
  return <div><label htmlFor={id} className="text-sm font-medium">{label}</label>
    {multiline ? <textarea {...props} rows={3} /> : <input {...props} type={type} />}</div>;
}

export function ContentSaveForm({ section, record, onResult, children }: {
  section: ContentSection; record?: ContentRecord; onResult: (result: ContentResult) => void; children: ReactNode;
}) {
  const statusId = useId(), orderId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, submit, pending] = useActionState(async (previous: ContentResult, form: FormData) => {
    const result = await saveContent(section, record?.id ?? null, record?.version ?? null, previous, form);
    if (result.ok && !record) formRef.current?.reset();
    onResult(result);
    return result;
  }, initial);
  return <form ref={formRef} action={submit} onSubmit={(event) => {
    // Preserve uncontrolled fields on rejected actions; clear only applied creates.
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    startTransition(() => submit(form));
  }} aria-label={record ? `Edit ${contentLabel(record)}` : `Tambah ${section}`} className="space-y-4">
    <fieldset disabled={pending} className="space-y-4">
      <legend className="sr-only">{record ? 'Edit konten' : 'Tambah konten'}</legend>
      {children}
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor={statusId} className="text-sm font-medium">Status</label>
          <select id={statusId} name="status" defaultValue={String(record?.input.status ?? 'draft')} className={editorialControl}><option value="draft">Draft</option><option value="published">Published</option></select></div>
        <div><label htmlFor={orderId} className="text-sm font-medium">Urutan</label>
          <input id={orderId} name="sort_order" type="number" required min={0} max={2147483647} step={1} defaultValue={Number(record?.input.sort_order ?? 0)} className={editorialControl} /></div>
      </div>
      <button type="submit" className={`${button} bg-slate-900 text-white`}>{pending ? 'Menyimpan…' : record ? 'Simpan perubahan' : 'Tambah konten'}</button>
    </fieldset>
    {!state.ok && <p role="alert" className="text-sm text-red-800">{state.message}</p>}
  </form>;
}

export function ContentDelete({ section, record, onResult }: {
  section: ContentSection; record: ContentRecord; onResult: (result: ContentResult) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null), cancel = useRef<HTMLButtonElement>(null);
  const [state, submit, pending] = useActionState(async (previous: ContentResult, form: FormData) => {
    const result = await deleteContent(section, record.id, record.version, previous, form);
    onResult(result); return result;
  }, initial);
  return <div className="mt-4 border-t border-slate-200 pt-4">
    <button type="button" ref={trigger} hidden={confirm} className={`${button} text-red-800`} onClick={() => { setConfirm(true); requestAnimationFrame(() => cancel.current?.focus()); }}>Hapus konten</button>
    {confirm && <form action={submit} aria-label={`Hapus ${contentLabel(record)}`} onKeyDown={(event) => {
      if (event.key === 'Escape') { event.preventDefault(); setConfirm(false); requestAnimationFrame(() => trigger.current?.focus()); }
    }}>
      <p className="text-sm">Hapus “{contentLabel(record)}”? Tindakan ini tidak dapat dibatalkan. Aset tidak otomatis dihapus.</p>
      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" ref={cancel} disabled={pending} className={button} onClick={() => { setConfirm(false); requestAnimationFrame(() => trigger.current?.focus()); }}>Batal</button>
        <button type="submit" disabled={pending} className={`${button} bg-red-800 text-white`}>{pending ? 'Menghapus…' : 'Ya, hapus konten'}</button>
      </div>
    </form>}
    {!state.ok && <p role="alert" className="mt-3 text-sm text-red-800">{state.message}</p>}
  </div>;
}
