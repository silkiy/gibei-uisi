'use client';

import { useRef, useState } from 'react';
import { contentLabel, type ContentRecord, type ContentResult } from '@/lib/admin/editorial-records';
import type { ContentSection } from '@/lib/admin/editorial-validation';
import type { SafeAssetResponse } from '@/lib/admin/assets';
import { MemberEditor } from './MemberEditor';
import { ResearchEditor } from './ResearchEditor';
import { DocumentationEditor } from './DocumentationEditor';
import { ContentDelete } from './EditorialForms';

export function EditorialAdmin({ section, records, assets }: { section: ContentSection; records: ContentRecord[]; assets: SafeAssetResponse[] }) {
  const [feedback, setFeedback] = useState<ContentResult>({ ok: false, message: '' });
  const status = useRef<HTMLParagraphElement>(null);
  function onResult(result: ContentResult) {
    setFeedback(result);
    if (result.ok) requestAnimationFrame(() => status.current?.focus());
  }
  function editor(record?: ContentRecord) {
    const props = { record, assets, onResult };
    if (section === 'riset') return <ResearchEditor {...props} />;
    if (section === 'dokumentasi') return <DocumentationEditor {...props} />;
    return <MemberEditor {...props} />;
  }
  return <div className="mt-5 space-y-6">
    <p className="text-sm text-slate-600">Hanya published yang tampil di beranda. Urutan kecil lebih dahulu; nilai sama diurutkan berdasarkan ID. Data contoh bukan konten resmi.</p>
    <p ref={status} tabIndex={-1} role="status" className="text-sm text-green-800">{feedback.ok ? feedback.message : ''}</p>
    <section aria-labelledby="new-content-heading" className="rounded-lg border border-slate-300 bg-white p-4 sm:p-6">
      <h3 id="new-content-heading" className="text-lg font-semibold">Tambah konten</h3>
      {editor()}
    </section>
    <h3 className="text-lg font-semibold">Daftar konten ({records.length})</h3>
    {records.length === 0 && <p>Belum ada konten. Tambahkan sebagai draft terlebih dahulu.</p>}
    {records.map((record) => <section key={record.id} aria-label={contentLabel(record)} className="min-w-0 rounded-lg border border-slate-300 bg-white p-4 sm:p-6">
      <h4 className="break-words text-lg font-semibold">{contentLabel(record)}</h4>
      <p className="mt-1 text-sm text-slate-600">{record.input.status === 'published' ? 'Published · tampil di beranda' : 'Draft · hanya admin'} · Urutan {record.input.sort_order}</p>
      <div key={record.version} className="mt-4">{editor(record)}<ContentDelete section={section} record={record} onResult={onResult} /></div>
    </section>)}
  </div>;
}
