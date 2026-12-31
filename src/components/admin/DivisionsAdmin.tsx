'use client';

import { startTransition, useActionState, useRef, useState } from 'react';
import { createDivision, updateDivision, deleteDivision } from '@/app/admin/(protected)/_actions/divisions';
import { DIVISION_ICONS, type AdminDivision, type DivisionResult } from '@/lib/admin/divisions';

const initial: DivisionResult = { ok: false, message: '' };
const control = 'mt-1 w-full rounded-md border border-slate-400 bg-white px-3 py-2 text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900';
const button = 'rounded-md border border-slate-400 px-4 py-2 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900 disabled:opacity-50';

function Feedback({ state }: { state: DivisionResult }) {
  return <p role={state.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${state.ok ? 'text-green-800' : 'text-red-800'}`}>{state.message}</p>;
}

function DivisionEditor({ division, onResult }: { division?: AdminDivision; onResult: (result: DivisionResult) => void }) {
  const formRef = useRef<HTMLFormElement>(null);
  const action = division ? updateDivision.bind(null, division.id, division.version) : createDivision;
  const [state, submit, pending] = useActionState(async (previous: DivisionResult, form: FormData) => {
    const result = await action(previous, form);
    if (result.ok && !division) formRef.current?.reset();
    onResult(result);
    return result;
  }, initial);
  const prefix = division?.id ?? 'new';
  return (
    <form ref={formRef} action={submit} onSubmit={(event) => {
      // A resolved validation error also triggers React's automatic form reset.
      event.preventDefault();
      if (pending) return;
      const form = new FormData(event.currentTarget);
      startTransition(() => submit(form));
    }} aria-label={division ? `Edit ${division.title}` : 'Tambah divisi'} className="mt-4">
      <fieldset disabled={pending} className="space-y-4">
        <legend className="sr-only">{division ? 'Edit divisi' : 'Tambah divisi'}</legend>
        <div>
          <label htmlFor={`${prefix}-title`} className="text-sm font-medium">Nama divisi</label>
          <input id={`${prefix}-title`} name="title" required maxLength={160} defaultValue={division?.title ?? ''} className={control} />
        </div>
        <div>
          <label htmlFor={`${prefix}-description`} className="text-sm font-medium">Deskripsi</label>
          <textarea id={`${prefix}-description`} name="description" required maxLength={2000} rows={3} defaultValue={division?.description ?? ''} className={control} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor={`${prefix}-icon`} className="text-sm font-medium">Ikon</label>
            <select id={`${prefix}-icon`} name="icon" defaultValue={division?.icon ?? 'users'} className={control}>
              {DIVISION_ICONS.map((icon) => <option key={icon} value={icon}>{icon}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor={`${prefix}-status`} className="text-sm font-medium">Status</label>
            <select id={`${prefix}-status`} name="status" defaultValue={division?.status ?? 'draft'} className={control}>
              <option value="draft">Draft</option><option value="published">Published</option>
            </select>
          </div>
          <div>
            <label htmlFor={`${prefix}-order`} className="text-sm font-medium">Urutan</label>
            <input id={`${prefix}-order`} name="sort_order" type="number" min={0} max={2147483647} step={1} required defaultValue={division?.sortOrder ?? 0} className={control} />
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input name="highlight" type="checkbox" defaultChecked={division?.highlight ?? false} className="h-4 w-4" />
          Sorot kartu divisi
        </label>
        <button type="submit" className={`${button} bg-slate-900 text-white`}>{pending ? 'Menyimpan…' : division ? 'Simpan perubahan' : 'Tambah divisi'}</button>
      </fieldset>
      {!state.ok && <Feedback state={state} />}
    </form>
  );
}

function DeleteDivision({ division, onResult }: { division: AdminDivision; onResult: (result: DivisionResult) => void }) {
  const [confirm, setConfirm] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const [state, submit, pending] = useActionState(async (previous: DivisionResult, form: FormData) => {
    const result = await deleteDivision(division.id, division.version, previous, form);
    onResult(result);
    return result;
  }, initial);
  return (
    <div className="mt-4 border-t border-slate-200 pt-4">
      <button ref={trigger} type="button" hidden={confirm} onClick={() => { setConfirm(true); requestAnimationFrame(() => cancel.current?.focus()); }} className={`${button} text-red-800`}>Hapus divisi</button>
      {confirm && <form action={submit} aria-label={`Hapus ${division.title}`}>
        <p className="text-sm">Hapus “{division.title}”? Divisi ini akan hilang dari beranda jika published. Tindakan ini tidak dapat dibatalkan.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button ref={cancel} type="button" disabled={pending} onClick={() => { setConfirm(false); requestAnimationFrame(() => trigger.current?.focus()); }} className={button}>Batal</button>
          <button type="submit" disabled={pending} className={`${button} bg-red-800 text-white`}>{pending ? 'Menghapus…' : 'Ya, hapus divisi'}</button>
        </div>
      </form>}
      {!state.ok && <Feedback state={state} />}
    </div>
  );
}

export function DivisionsAdmin({ divisions }: { divisions: AdminDivision[] }) {
  const [feedback, setFeedback] = useState(initial);
  return (
    <div className="admin-section-stack">
      <p className="text-sm text-slate-600">Hanya published yang tampil di beranda. Urutan kecil tampil lebih dahulu; nilai sama diurutkan berdasarkan ID. Judul dan tata letak section tidak berubah.</p>
      <p role="status" className="text-sm text-green-800">{feedback.ok ? feedback.message : ''}</p>
      <section aria-labelledby="new-division-title" className="admin-create">
        <details>
        <summary><h3 id="new-division-title">Tambah divisi</h3><span className="admin-disclosure-hint">Buka form</span></summary>
        <div className="admin-editor">
        <DivisionEditor onResult={setFeedback} />
        </div>
        </details>
      </section>
      <h3 className="text-lg font-semibold">Daftar divisi ({divisions.length})</h3>
      {divisions.length === 0 && <p>Belum ada divisi. Tambahkan divisi pertama sebagai draft.</p>}
      {divisions.map((division) => (
        <section key={division.id} aria-label={division.title} className="admin-record">
          <details className="admin-record-editor">
          <summary>
            <span className="admin-record-label"><strong>{division.title}</strong><span className="admin-record-meta"><span className="admin-status" data-status={division.status}>{division.status === 'published' ? 'Published' : 'Draft'}</span><span>Urutan {division.sortOrder}</span>{division.highlight && <span>Disorot</span>}</span></span>
            <span className="admin-disclosure-hint">Edit<span className="sr-only"> {division.title}</span></span>
          </summary>
          <div className="admin-editor">
          <DivisionEditor key={division.version} division={division} onResult={setFeedback} />
          <DeleteDivision key={`delete-${division.version}`} division={division} onResult={setFeedback} />
          </div>
          </details>
        </section>
      ))}
    </div>
  );
}
