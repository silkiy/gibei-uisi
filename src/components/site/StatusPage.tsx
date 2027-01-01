import Link from 'next/link';
import styles from './StatusPage.module.css';

interface StatusPageProps {
  title: string;
  message: string;
  note?: string;
  code?: string;
  primaryHref: '/' | '/admin/login';
  primaryLabel: string;
  admin?: boolean;
}

export function StatusPage({ title, message, note, code, primaryHref, primaryLabel, admin = false }: StatusPageProps) {
  return (
    <main id={admin ? 'admin-main' : 'main-content'} className={styles.page}>
      <div className={styles.content}>
        <p className={styles.brand}>GIBEI <span>UISI</span></p>
        <section aria-labelledby="status-page-title" className={styles.panel}>
          {code && <p className={styles.code}>{code}</p>}
          <h1 id="status-page-title">{title}</h1>
          <p className={styles.message}>{message}</p>
          <div className={styles.actions}>
            {primaryHref === '/admin/login' ? (
              // Login needs a new document so its nonce and Turnstile CSP apply.
              <a className={styles.primary} href={primaryHref}>{primaryLabel}</a>
            ) : <Link className={styles.primary} href={primaryHref}>{primaryLabel}</Link>}
            {admin && <Link className={styles.secondary} href="/">Kembali ke beranda</Link>}
          </div>
          {note && <p className={styles.note}>{note}</p>}
        </section>
      </div>
    </main>
  );
}
