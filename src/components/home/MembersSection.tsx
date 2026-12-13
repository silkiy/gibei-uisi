import Image from 'next/image';
import { Section, SectionHeading } from '@/components/site/Section';

const members = [
  {
    id: 'mem-ketua-umum',
    name: 'Nama Ketua Umum',
    role: 'Ketua Umum',
  },
  {
    id: 'mem-wakil-ketua',
    name: 'Nama Wakil Ketua',
    role: 'Wakil Ketua',
  },
  {
    id: 'mem-sekretaris',
    name: 'Nama Sekretaris',
    role: 'Sekretaris',
  },
  {
    id: 'mem-bendahara',
    name: 'Nama Bendahara',
    role: 'Bendahara',
  },
] as const;

export function MembersSection() {
  return (
    <Section className="section members-section" id="pengurus" labelledBy="members-title">
      <SectionHeading
        eyebrow="Pengurus GIBEI UISI"
        title="Anggota Pengurus"
        titleId="members-title"
        description="Kenali penggerak utama yang memimpin, mengelola, dan mengembangkan aktivitas GIBEI UISI."
      />
      <p className="section-note centered" id="members-note">
        Data contoh · nama dan foto pengurus resmi akan diperbarui.
      </p>
      <ul className="members-grid" aria-describedby="members-note">
        {members.map((member) => (
          <li key={member.id}>
            <article className="member-card">
              <div className="member-photo">
                <Image
                  src="/images/gibei-mark.jpg"
                  alt={`Foto contoh ${member.name}`}
                  width={640}
                  height={800}
                  sizes="(max-width: 639px) calc(100vw - 40px), (max-width: 899px) 50vw, 300px"
                />
                <span className="member-photo-label">Foto ilustrasi</span>
              </div>
              <div className="member-info">
                <h3>{member.name}</h3>
                <p>{member.role}</p>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </Section>
  );
}
