import Image from 'next/image';
import { Section, SectionHeading } from '@/components/site/Section';
import { staticMembers, type MemberCard } from '@/lib/admin/public-content';

const examples = new Map(staticMembers().map((member) => [member.id, member]));

export function MembersSection({ members = staticMembers() }: { members?: MemberCard[] }) {
  const preview = members.length > 0 && members.every((member) => {
    const example = examples.get(member.id);
    return example?.name === member.name && example.role === member.role && member.photo === null;
  });
  return (
    <Section className="section members-section" id="pengurus" labelledBy="members-title">
      <SectionHeading
        eyebrow="Pengurus GIBEI UISI"
        title="Anggota Pengurus"
        titleId="members-title"
        description="Kenali penggerak utama yang memimpin, mengelola, dan mengembangkan aktivitas GIBEI UISI."
      />
      {(preview || members.length === 0) && <p className="section-note centered" id="members-note">
        {preview ? 'Data contoh · nama dan foto pengurus resmi akan diperbarui.' : 'Informasi pengurus belum tersedia.'}
      </p>}
      <ul className="members-grid" aria-describedby={preview || members.length === 0 ? 'members-note' : undefined}>
        {members.map((member) => (
          <li key={member.id}>
            <article className="member-card">
              <div className="member-photo">
                <Image
                  src={member.photo ? `/api/assets/${member.photo.id}` : '/images/gibei-mark.jpg'}
                  alt={member.photo?.alt ?? `Foto contoh ${member.name}`}
                  unoptimized={Boolean(member.photo)}
                  width={640}
                  height={800}
                  sizes="(max-width: 639px) calc(100vw - 40px), (max-width: 899px) 50vw, 300px"
                />
                {!member.photo && <span className="member-photo-label">Foto ilustrasi</span>}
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
