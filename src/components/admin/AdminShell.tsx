import type { ReactNode } from 'react';
import Link from 'next/link';
import { ADMIN_SECTIONS, type AdminSectionId } from '@/lib/admin/contracts';
import './admin.css';
import { StatusPage } from '@/components/site/StatusPage';

interface AdminShellProps {
  activeSection: AdminSectionId | null;
  children: ReactNode;
  logoutAction: () => Promise<void>;
}

export function AdminAccessDenied() {
  return (
    <StatusPage
      admin
      title="Akses ditolak"
      message="Halaman ini hanya dapat diakses oleh admin yang berwenang. Silakan masuk menggunakan akun admin yang aktif."
      note="Jika Anda memerlukan akses, hubungi pengelola akun GIBEI UISI."
      primaryHref="/admin/login"
      primaryLabel="Masuk ke admin"
    />
  );
}

export function AdminShell({ activeSection, children, logoutAction }: AdminShellProps) {
  return (
    <div className="admin-workspace">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:outline focus:outline-2 focus:outline-offset-2 focus:outline-slate-900"
      >
        Langsung ke konten admin
      </a>
      <header className="admin-sidebar">
          <div className="admin-identity">
            <Link href="/admin" className="admin-wordmark" aria-label="GIBEI UISI: ringkasan admin">GIBEI{' '}<span>UISI</span></Link>
            <h1>Admin Dashboard</h1>
          </div>
            <nav aria-label="Menu admin" className="admin-navigation">
              {ADMIN_SECTIONS.map((section) => {
                const current = activeSection === section.id;
                return (
                  <Link
                    key={section.id}
                    href={section.href}
                    aria-current={current ? 'page' : undefined}
                    className="admin-nav-link"
                  >
                    {section.label}
                  </Link>
                );
              })}
            </nav>
            <div className="admin-sidebar-footer">
              <p>Kelola konten beranda.<br />Draft hanya terlihat oleh admin.</p>
            <form action={logoutAction} className="admin-logout">
              <button
                type="submit"
                className="admin-logout-button"
              >
                Keluar
              </button>
            </form>
            </div>
      </header>
      <main id="admin-main" tabIndex={-1} className="admin-main">
        <div className="admin-topbar"><span>Ruang pengelolaan konten</span><Link href="/" target="_blank" rel="noopener noreferrer">Lihat beranda <span className="sr-only">(tab baru)</span></Link></div>
        {children}
      </main>
    </div>
  );
}
