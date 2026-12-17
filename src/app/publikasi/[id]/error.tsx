'use client';

import Link from 'next/link';
import styles from '@/components/site/ResearchArticle.module.css';

export default function PublicationError({ retry }: { retry: () => void }) {
  return <main className={styles.error}>
    <h1>Publikasi belum dapat dimuat</h1>
    <p>Kami belum dapat mengambil publikasi saat ini. Silakan coba kembali beberapa saat lagi.</p>
    <button type="button" onClick={() => retry()}>Coba lagi</button>
    <Link href="/#publikasi">Kembali ke publikasi</Link>
  </main>;
}
