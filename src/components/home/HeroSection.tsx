import { Icon } from '@/components/site/Icon';
import { SITE_LOCATION } from '@/content/site-location';

const statistics = [
  { value: '1,200+', label: 'Mahasiswa Terliterasi', valueClassName: 'text-[#0f172a]' },
  { value: '8 Divisi', label: 'Struktur Penggerak', valueClassName: 'text-[#006194]' },
  { value: '40+', label: 'Riset & Publikasi', valueClassName: 'text-[#0f172a]' },
  { value: '100%', label: 'Resmi Mitra BEI', valueClassName: 'text-[#059669]' },
];

export function HeroSection() {
  return (
    <section
      id="beranda"
      aria-labelledby="hero-title"
      tabIndex={-1}
      className="relative overflow-hidden px-4 py-16 sm:px-6 sm:py-20 lg:px-6 lg:py-28"
    >
      <div className="relative mx-auto grid max-w-[1280px] gap-8 lg:grid-cols-12 lg:items-center lg:gap-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 hidden h-[420px] w-[720px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f0f7ff] opacity-80 blur-[64px] lg:block"
        />

        <div className="relative lg:col-span-7">
          <h1
            id="hero-title"
            className="text-balance text-[32px] font-extrabold leading-[1.2] tracking-[-0.04em] text-[#0f172a] sm:text-[44px] lg:text-[52px] lg:leading-[52px] lg:tracking-[-1.3px]"
          >
            Edukasi &amp; Literasi Pasar Modal Terpercaya untuk{' '}
            <span className="text-[#006194]">Generasi Muda</span>
          </h1>

          <p className="mt-5 max-w-[576px] text-[16px] leading-[28px] text-[#475569] sm:text-[18px]">
            Membentuk investor muda yang analitis, cerdas, dan beretika melalui ekosistem pembelajaran
            bursa yang aplikatif di lingkungan kampus UISI.
          </p>

          <div className="mt-6 flex flex-col gap-3 pb-6 pt-2 sm:flex-row sm:items-center sm:gap-[14px]">
            <a
              className="button button-primary px-6 py-3.5"
              href="#publikasi"
            >
              Jelajahi Edukasi &amp; Riset <Icon name="arrow" />
            </a>
            <a className="button button-secondary px-[25px] py-[15px]" href="#tentang">
              Tentang Organisasi
            </a>
          </div>

          <dl
            className="grid grid-cols-2 gap-4 rounded-2xl border border-[#f1f5f9] bg-white/80 p-[17px] shadow-sm backdrop-blur-[4px] sm:grid-cols-4 sm:gap-0"
            aria-describedby="statistics-note"
          >
            {statistics.map(({ value, label, valueClassName }, index) => (
              <div
                key={label}
                className={[
                  'flex flex-col gap-0.5 p-3',
                  index > 0 ? 'sm:border-l sm:border-[#f1f5f9]' : '',
                ].join(' ')}
              >
                <dt className="order-2 text-[12px] font-medium text-[#64748b]">{label}</dt>
                <dd
                  className={[
                    'order-1 text-[24px] font-extrabold leading-[32px] tracking-[-0.02em]',
                    valueClassName,
                  ].join(' ')}
                >
                  {value}
                </dd>
              </div>
            ))}
          </dl>

          <p className="sample-caption mt-4" id="statistics-note">
            Statistik ilustrasi · data contoh untuk pratinjau
          </p>
        </div>

        <div
          className="relative hidden min-h-[280px] overflow-hidden rounded-3xl border border-[#e2e8f0]/80 bg-white p-px shadow-[0_20px_25px_-5px_rgba(0,0,0,0.1),0_8px_10px_-6px_rgba(0,0,0,0.1)] sm:min-h-[320px] lg:col-span-5 lg:block lg:min-h-[368px]"
        >
          <div className="px-8 pb-28 pt-20">
            <p className="eyebrow">Ruang belajar pasar modal</p>
            <p className="mt-4 text-3xl font-bold leading-tight text-slate-900">Belajar. Meneliti.<br />Bertumbuh bersama.</p>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-600">Dari literasi dasar hingga kajian mahasiswa, bangun pemahaman investasi yang analitis dan beretika.</p>
          </div>
          <div className="absolute right-4 top-4 inline-flex items-center gap-1.5 rounded-full border border-[#f1f5f9] bg-white/90 px-[15px] py-[9px] shadow-sm backdrop-blur-[12px]">
            <span className="sr-only">Aktif:</span>
            <span className="text-[12px] font-semibold text-[#1e293b]">SPM &amp; Riset Aktif</span>
          </div>

          <div className="absolute bottom-4 left-4 inline-flex items-center gap-3 rounded-2xl border border-[#f1f5f9] bg-white/90 p-[15px] shadow-[0_4px_6px_-1px_rgba(0,0,0,0.1),0_2px_4px_-2px_rgba(0,0,0,0.1)] backdrop-blur-[12px]">
            <span aria-hidden="true" className="size-2.5 rounded-full bg-[#10b981]" />
            <span className="flex flex-col gap-0.5">
              <span className="text-[12px] font-bold text-[#0f172a]">Galeri Investasi Resmi BEI</span>
              <span className="text-[11px] font-medium text-[#64748b]">{SITE_LOCATION.campus} • {SITE_LOCATION.city}</span>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
