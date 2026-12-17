import { Icon } from '@/components/site/Icon';
import { Section, SectionHeading } from '@/components/site/Section';
import { staticDivisions } from '@/lib/admin/public-divisions';
import type { DivisionCard } from '@/lib/admin/divisions';

export function DivisionsSection({ divisions = staticDivisions() }: { divisions?: DivisionCard[] }) {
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
