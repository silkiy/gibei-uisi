import Image from 'next/image';
import { Section, SectionHeading } from '@/components/site/Section';

const documentations = [
  {
    src: '/images/hero-community-v3.png',
    alt: 'Dokumentasi kegiatan komunitas GIBEI',
  },
  {
    src: '/images/hero-learning-v2.png',
    alt: 'Dokumentasi pembelajaran literasi pasar modal GIBEI',
  },
];

export function EventsSection() {
  return (
    <Section className="section section-tinted" id="kegiatan" labelledBy="events-title">
      <SectionHeading
        eyebrow="Dokumentasi"
        title="Foto & Dokumentasi Kegiatan GIBEI"
        titleId="events-title"
        description="Arsip visual momen pembelajaran, pelatihan, dan kolaborasi anggota GIBEI."
      />

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {documentations.map(({ src, alt }) => (
          <figure key={src} className="m-0 overflow-hidden rounded-2xl border border-[#e7edf4] bg-white">
            <div className="relative aspect-[4/3] w-full bg-[#f8fafc]">
              <Image
                src={src}
                alt={alt}
                fill
                sizes="(max-width: 640px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
          </figure>
        ))}
      </div>
    </Section>
  );
}
