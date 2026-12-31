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
  return <div className="admin-section-stack">
    <p className="text-sm text-slate-600">Hanya published yang tampil di beranda. Urutan kecil lebih dahulu; nilai sama diurutkan berdasarkan ID. Data contoh bukan konten resmi.</p>
    <p ref={status} tabIndex={-1} role="status" className="text-sm text-green-800">{feedback.ok ? feedback.message : ''}</p>
    <section aria-labelledby="new-content-heading" className="admin-create">
      <details>
      <summary><h3 id="new-content-heading">Tambah konten</h3><span className="admin-disclosure-hint">Buka form</span></summary>
      <div className="admin-editor">{editor()}</div>
      </details>
    </section>
    <h3 className="text-lg font-semibold">Daftar konten ({records.length})</h3>
    {records.length === 0 && <p>Belum ada konten. Tambahkan sebagai draft terlebih dahulu.</p>}
    {records.map((record) => <section key={record.id} aria-label={contentLabel(record)} className="admin-record">
      <details className="admin-record-editor">
      <summary>
        <span className="admin-record-label"><strong>{contentLabel(record)}</strong><span className="admin-record-meta"><span className="admin-status" data-status={String(record.input.status)}>{record.input.status === 'published' ? 'Published' : 'Draft'}</span><span>Urutan {record.input.sort_order}</span></span></span>
        <span className="admin-disclosure-hint">Edit<span className="sr-only"> {contentLabel(record)}</span></span>
      </summary>
      <div key={record.version} className="admin-editor">{editor(record)}<ContentDelete section={section} record={record} onResult={onResult} /></div>
      </details>
    </section>)}
  </div>;
}
