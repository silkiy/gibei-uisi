import { Icon } from '@/components/site/Icon';
import { Section, SectionHeading } from '@/components/site/Section';
import Image from 'next/image';
import { staticResearch, type ResearchCard } from '@/lib/admin/public-content';

const dateFormat = new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export function PublicationSection({ publications = staticResearch() }: { publications?: ResearchCard[] }) {
  const available = publications.some((publication) => publication.articleHref !== null);
  const preview = publications.length > 0 && !available;
  return (
    <Section id="publikasi" labelledBy="publications-title">
      <SectionHeading
        row
        eyebrow="Publikasi & Analisis"
        title="Riset Terkini Mahasiswa"
        titleId="publications-title"
        aside={preview ? <span className="preview-label">Pratinjau konten</span> : undefined}
      />
      <p className="section-note" id="publication-note">
        {publications.length === 0 ? 'Belum ada publikasi yang diterbitkan.' : available ? 'Baca publikasi selengkapnya. Lampiran atau tautan sumber tersedia di halaman detail jika disertakan.' : 'Contoh publikasi untuk pratinjau. Materi resmi akan tersedia setelah diterbitkan.'}
      </p>
      <div className="publications-grid">
        {publications.map((publication) => (
          <article className="publication-card" key={publication.id}>
            {publication.cover && <div className="relative mb-4 aspect-[4/3] w-full overflow-hidden rounded-lg">
              <Image src={`/api/assets/${publication.cover.id}`} alt={publication.cover.alt} fill unoptimized sizes="(max-width: 639px) 100vw, 33vw" className="object-cover" />
            </div>}
            <div className="publication-meta">
              <span className="tag">{publication.category}</span>
              <time dateTime={publication.date}>{dateFormat.format(new Date(`${publication.date}T00:00:00Z`))}</time>
            </div>
            <h3>{publication.title}</h3>
            <p>{publication.description}</p>
            <div className="publication-footer">
              <span>{publication.author}</span>
              {publication.articleHref ? <a href={publication.articleHref}>
                Baca selengkapnya
                <Icon name="arrow" />
              </a> : <button type="button" disabled aria-describedby="publication-note">
                {publication.actionLabel}
                <Icon name="arrow" />
              </button>}
            </div>
          </article>
        ))}
      </div>
      <p className="disclaimer" id="disclaimer" tabIndex={-1}>
        Seluruh materi riset bersifat edukatif untuk kebutuhan akademis civitas UISI dan bukan
        merupakan anjuran transaksi investasi.
      </p>
    </Section>
  );
}
