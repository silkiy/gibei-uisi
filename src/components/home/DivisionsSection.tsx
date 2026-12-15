import { Icon, type IconName } from '@/components/site/Icon';
import { Section, SectionHeading } from '@/components/site/Section';

const divisions: {
  id: string;
  icon: IconName;
  title: string;
  description: string;
  highlight?: boolean;
}[] = [
  {
    id: 'div-secretary',
    icon: 'pen',
    title: 'Secretary',
    description:
      'Pengelolaan administrasi kelembagaan, persuratan resmi, dan dokumentasi tata kelola internal.',
  },
  {
    id: 'div-treasurer',
    icon: 'wallet',
    title: 'Treasurer',
    description:
      'Manajemen perbendaharaan, anggaran operasional kegiatan, dan akuntabilitas keuangan organisasi.',
  },
  {
    id: 'div-strategy',
    icon: 'trend',
    title: 'Strategy',
    highlight: true,
    description:
      'Penyusunan kurikulum kelas investasi terpadu, watchlist berkala, dan simulasi strategi portofolio.',
  },
  {
    id: 'div-research',
    icon: 'search',
    title: 'Research',
    description:
      'Kajian valuasi fundamental emiten, laporan Equity Snapshot, serta panduan riset ilmiah pasar modal.',
  },
  {
    id: 'div-human-resource',
    icon: 'badge',
    title: 'Human Resource',
    description:
      'Pelaksanaan rekrutmen terbuka, evaluasi performa, serta pengembangan kepemimpinan anggota.',
  },
  {
    id: 'div-partnership',
    icon: 'handshake',
    title: 'Partnership',
    description:
      'Membangun relasi kemitraan strategis dengan IDX, sekuritas anggota bursa, dan sponsor.',
  },
  {
    id: 'div-event-organizer',
    icon: 'calendar',
    title: 'Event Organizer',
    description:
      'Perencanaan dan eksekusi seminar, workshop SPM, dan kompetisi pasar modal tingkat nasional.',
  },
  {
    id: 'div-media-communication',
    icon: 'message',
    title: 'Media Communication',
    description:
      'Produksi infografis edukasi, publikasi media sosial, dan penyampaian informasi kepada publik.',
  },
];

export function DivisionsSection() {
  return (
    <Section className="section section-tinted" id="divisi" labelledBy="divisions-title">
      <SectionHeading
        eyebrow="Struktur Penggerak"
        title="Divisi"
        titleId="divisions-title"
        description="Setiap divisi saling berkolaborasi menjaga kualitas edukasi, manajemen profesional, serta jangkauan publik organisasi."
      />
      <div className="divisions-grid">
        {divisions.map((division) => (
          <article
            className={`division-card${division.highlight ? ' division-highlight' : ''}`}
            key={division.id}
          >
            <span className="icon-box icon-box-subtle">
              <Icon name={division.icon} />
            </span>
            <h3>{division.title}</h3>
            <p>{division.description}</p>
          </article>
        ))}
      </div>
    </Section>
  );
}
