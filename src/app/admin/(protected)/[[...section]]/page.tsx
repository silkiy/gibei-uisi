import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { AdminAccessDenied, AdminShell } from '@/components/admin/AdminShell';
import { logout } from '@/app/admin/login/actions';
import { requireAdmin } from '@/lib/admin/auth';
import { ADMIN_SECTIONS, adminDocumentTitle, isAdminSection, type AdminSectionId } from '@/lib/admin/contracts';
import { DivisionsAdmin } from '@/components/admin/DivisionsAdmin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { DIVISION_COLUMNS, projectAdminDivision, type AdminDivision } from '@/lib/admin/divisions';
import { EditorialSection } from '@/components/admin/EditorialSection';
import Link from 'next/link';

export async function generateMetadata({ params }: { params: Promise<{ section?: string[] }> }): Promise<Metadata> {
  return { title: adminDocumentTitle((await params).section) };
}

export default async function ProtectedAdminPage({
  params,
}: {
  params: Promise<{ section?: string[] }>;
}) {
  try {
    await requireAdmin();
  } catch {
    return <AdminAccessDenied />;
  }

  const { section: requestedSection } = await params;
  let activeSection: AdminSectionId | null = null;

  if (requestedSection !== undefined) {
    if (requestedSection.length !== 1 || !isAdminSection(requestedSection[0])) notFound();
    activeSection = requestedSection[0];
  }

  const currentSection = activeSection
    ? ADMIN_SECTIONS.find((section) => section.id === activeSection)
    : null;
  const title = currentSection?.title ?? 'Ringkasan';
  const headingId = `admin-${activeSection ?? 'home'}-title`;
  let divisions: AdminDivision[] | null = null;
  if (activeSection === 'divisi') {
    try {
      const client = await createSupabaseServerClient();
      const { data, error } = await client.from('divisions').select(DIVISION_COLUMNS)
        .order('sort_order').order('id');
      if (error || !data) throw new Error('Unavailable');
      divisions = data.map(projectAdminDivision);
    } catch { /* Safe, visible failure instead of a misleading empty list. */ }
  }

  return (
    <AdminShell activeSection={activeSection} logoutAction={logout}>
      <section aria-labelledby={headingId} className="admin-page">
        <h2 id={headingId} className="mt-1 text-2xl font-semibold text-slate-950">
          {title}
        </h2>
        {activeSection === 'divisi' ? (
          divisions ? <DivisionsAdmin divisions={divisions} /> :
            <p role="alert" className="mt-4 text-red-800">Daftar divisi tidak dapat dimuat. Muat ulang halaman untuk mencoba lagi.</p>
        ) : activeSection ? <EditorialSection section={activeSection} /> : <>
        <p className="mt-3 max-w-xl text-slate-600">
          Pilih Divisi, Anggota Pengurus, Riset, atau Dokumentasi untuk mengelola konten.
          Simpan sebagai draft terlebih dahulu, lalu terbitkan saat siap.
        </p>
        <div className="admin-overview">{ADMIN_SECTIONS.map((section) => <Link key={section.id} href={section.href}>
          <span><strong>{section.label}</strong><small>{section.id === 'divisi' ? 'Nama, deskripsi, ikon dan sorotan divisi.' : section.id === 'pengurus' ? 'Profil, jabatan dan foto pengurus.' : section.id === 'riset' ? 'Kajian mahasiswa, tautan dan file riset.' : 'Foto kegiatan, alt gambar dan caption.'}</small></span>
          <span>Kelola<span className="sr-only"> {section.label}</span></span>
        </Link>)}</div></>}
      </section>
    </AdminShell>
  );
}
