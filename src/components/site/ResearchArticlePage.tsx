import Link from 'next/link';
import Image from 'next/image';
import type { ResearchArticle } from '@/lib/admin/research-articles';
import styles from './ResearchArticle.module.css';

const dateFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' });

export function ResearchArticlePage({ article }: { article: ResearchArticle }) {
  const paragraphs = article.body?.split(/\r?\n[ \t]*\r?\n/u).filter((value) => value.trim());
  return <div className={styles.page}>
    <a href="#article-main" className="skip-link">Lewati ke isi publikasi</a>
    <header className={styles.header}>
      <Link href="/" className={styles.brand}>GIBEI UISI</Link>
      <Link href="/#publikasi" className={styles.back}>Kembali ke publikasi</Link>
    </header>
    <main id="article-main" tabIndex={-1} className={styles.main}>
      <article>
        <div className={styles.meta}><span>{article.category}</span><time dateTime={article.date}>{dateFormat.format(new Date(`${article.date}T00:00:00Z`))}</time></div>
        <h1>{article.title}</h1>
        <p className={styles.author}>Oleh {article.author}</p>
        <p className={styles.summary}>{article.description}</p>
        {article.cover && <div className={styles.cover}>
          <Image src={`/api/assets/${article.cover.id}`} alt={article.cover.alt} width={1200} height={800} unoptimized sizes="(max-width: 767px) 100vw, 760px" />
        </div>}
        <div className={styles.body}>
          {paragraphs?.length ? paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>) :
            <p className={styles.empty}>Isi artikel lengkap belum ditambahkan.</p>}
        </div>
        {article.href && <section className={styles.source} aria-labelledby="article-source-title">
          <h2 id="article-source-title">Lampiran &amp; sumber</h2>
          <p>Materi pendukung publikasi ini dapat dibuka melalui tautan berikut.</p>
          <a href={article.href}>{article.actionLabel}</a>
        </section>}
        <aside className={styles.disclaimer} aria-label="Disclaimer edukasi">
          Seluruh materi riset bersifat edukatif untuk kebutuhan akademis civitas UISI dan bukan
          merupakan anjuran transaksi investasi.
        </aside>
      </article>
      <Link href="/#publikasi" className={styles.back}>Kembali ke publikasi</Link>
    </main>
  </div>;
}
