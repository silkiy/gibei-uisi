import { Icon } from '@/components/site/Icon';
import { Section, SectionHeading } from '@/components/site/Section';

const publications = [
  {
    id: 'res-1',
    category: 'Equity Snapshot',
    date: '28 Okt 2026',
    dateTime: '2026-10-28',
    title: 'Evaluasi Kinerja & Valuasi Fundamental Emiten Semen (IDX: SMGR)',
    description:
      'Analisis efisiensi biaya operasional, utilisasi kapasitas produksi terintegrasi di Jawa Timur, serta rasio valuasi PBV dan PER industri.',
    author: 'Tim Divisi Riset',
    action: 'Baca Riset',
  },
  {
    id: 'res-2',
    category: 'Modul Pemula',
    date: '24 Okt 2026',
    dateTime: '2026-10-24',
    title: 'Mengenal Mekanisme Kliring KPEI dan Penyimpanan Aset KSEI',
    description:
      'Panduan dasar untuk investor pemula mengenai alur penyelesaian transaksi bursa T+2, keamanan rekening SID, dan struktur SRO pasar modal.',
    author: 'Divisi Edukasi',
    action: 'Baca Modul',
  },
  {
    id: 'res-3',
    category: 'Metodologi',
    date: '19 Okt 2026',
    dateTime: '2026-10-19',
    title: 'Screening Saham Sektor Konsumer Berdasarkan ROE dan Operating Cashflow',
    description:
      'Kriteria kuantitatif menyaring emiten Consumer Non-Cyclical berkinerja defensif dengan daya tahan harga dan struktur modal yang sehat.',
    author: 'FEB UISI Research',
    action: 'Unduh PDF',
  },
];

export function PublicationSection() {
  return (
    <Section id="publikasi" labelledBy="publications-title">
      <SectionHeading
        row
        eyebrow="Publikasi & Analisis"
        title="Riset Terkini Mahasiswa"
        titleId="publications-title"
        aside={<span className="preview-label">Pratinjau konten</span>}
      />
      <p className="section-note" id="publication-note">
        Contoh publikasi untuk pratinjau. Materi resmi akan tersedia setelah diterbitkan.
      </p>
      <div className="publications-grid">
        {publications.map((publication) => (
          <article className="publication-card" key={publication.id}>
            <div className="publication-meta">
              <span className="tag">{publication.category}</span>
              <time dateTime={publication.dateTime}>{publication.date}</time>
            </div>
            <h3>{publication.title}</h3>
            <p>{publication.description}</p>
            <div className="publication-footer">
              <span>{publication.author}</span>
              <button type="button" disabled aria-describedby="publication-note">
                {publication.action}
                <Icon name="arrow" />
              </button>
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
