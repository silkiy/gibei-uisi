import Image from 'next/image';
import { Section, SectionHeading } from '@/components/site/Section';
import { staticDocumentation, type DocumentationCard } from '@/lib/admin/public-content';

export function EventsSection({ documentations = staticDocumentation() }: { documentations?: DocumentationCard[] }) {
  return (
    <Section className="section section-tinted" id="kegiatan" labelledBy="events-title">
      <SectionHeading
        eyebrow="Dokumentasi"
        title="Foto & Dokumentasi Kegiatan GIBEI"
        titleId="events-title"
        description="Arsip visual momen pembelajaran, pelatihan, dan kolaborasi anggota GIBEI."
      />

      {documentations.length === 0 && <p className="section-note centered">Belum ada dokumentasi kegiatan yang diterbitkan.</p>}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        {documentations.map(({ src, alt, caption }) => (
          <figure key={src} className="m-0 overflow-hidden rounded-2xl border border-[#e7edf4] bg-white">
            <div className="relative aspect-[4/3] w-full bg-[#f8fafc]">
              <Image
                src={src}
                alt={alt}
                fill
                unoptimized={src.startsWith('/api/assets/')}
                sizes="(max-width: 640px) 100vw, 50vw"
                className="object-cover"
              />
            </div>
            {caption && <figcaption className="px-4 py-3 text-sm text-slate-700">{caption}</figcaption>}
          </figure>
        ))}
      </div>
    </Section>
  );
}
