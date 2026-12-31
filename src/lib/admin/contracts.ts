/**
 * Kontrak data admin (scope sempit) — sesuai repo terbaru `67c4c7c`.
 * Judul/eyebrow/layout section TETAP di kode. Section keempat = Foto & Dokumentasi Kegiatan GIBEI
 * (bukan Kegiatan & Seminar Mendatang). Tidak ada `events`. Tidak ada role publik.
 */

export type PublishStatus = 'draft' | 'published';
export type AssetKind = 'image' | 'pdf' | 'slide' | 'document';

export interface Asset {
  id: string;
  kind: AssetKind;
  storagePath: string; // bucket + path; bukan direktori publik bebas
  bucket: string;
  mime: string;
  sizeBytes: number;
  width: number | null;
  height: number | null;
  alt: string; // wajib untuk gambar; kosong hanya kalau dekoratif
  caption: string | null;
  title: string | null;
  isPublic: boolean; // hanya aset terbit bisa diakses publik
  createdAt: string; // ISO 8601
}

export interface AdminUser {
  id: string;
  // Satu akun admin aktif; akses penuh. Tidak ada role hierarchy untuk scope ini.
  isActive: boolean;
  createdAt: string; // ISO 8601
}

interface EditorialBase {
  id: string;
  status: PublishStatus;
  sortOrder: number; // ascending; deterministik
  createdAt: string;
  updatedAt: string;
}

export interface Division extends EditorialBase {
  title: string;
  description: string;
  icon: string; // nama Icon existing; bukan HTML
  highlight: boolean; // mis. Strategy
}

export interface Member extends EditorialBase {
  name: string;
  role: string; // jabatan; TIDAK mengedit judul section
  photoAssetId: string | null;
}

export interface Research extends EditorialBase {
  category: string;
  date: string; // date-only YYYY-MM-DD; sumber/tanggal; tidak dibuat palsu
  title: string;
  description: string;
  author: string;
  articleBody?: string | null; // nullable for legacy content; not part of card DTO
  actionLabel: string;
  linkUrl: string | null; // https saja; divalidasi server-side
  fileAssetId: string | null; // PDF/slide/dokumen; file terbit = versi yang diunduh
  coverAssetId: string | null;
  // disclaimer edukasi TETAP statis; tidak masuk skema
}

/**
 * Foto & Dokumentasi Kegiatan GIBEI (`EventsSection`, id="kegiatan").
 * Section eyebrow/judul/deskripsi TETAP statis. Bukan event seminar; tidak ada tanggal event,
 * lokasi, link pendaftaran, atau event_status.
 */
export interface Documentation extends EditorialBase {
  imageAssetId: string | null; // sumber gambar uploaded; asset kind image
  imagePath: string | null; // static fallback `/images/...` atau signed/public URL aman
  alt: string; // wajib; kosong hanya kalau dekoratif
  caption: string | null;
  // saat ini rendering Next <Image fill sizes ... className object-cover>, ratio 4/3; layout statis
}

// Public projection: hanya field aman; tidak ada draft/admin/audit.
export type PublicDivision = Omit<Division, 'status' | 'createdAt' | 'updatedAt'>;
export type PublicMember = Omit<Member, 'status' | 'createdAt' | 'updatedAt'>;
export type PublicResearch = Omit<Research, 'status' | 'createdAt' | 'updatedAt' | 'articleBody'>;
export type PublicDocumentation = Omit<Documentation, 'status' | 'createdAt' | 'updatedAt'>;

/** Field konten statis yang TIDAK boleh dinamis. Dijaga di kode. */
export const STATIC_SECTION_KEYS = [
  'eyebrow',
  'title',
  'heading',
  'sectionTitle',
  'layout',
  'disclaimer',
  'note',
] as const;

export const ADMIN_SECTIONS = [
  { id: 'divisi', href: '/admin/divisi', label: 'Divisi', title: 'Divisi' },
  { id: 'pengurus', href: '/admin/pengurus', label: 'Anggota Pengurus', title: 'Anggota Pengurus' },
  { id: 'riset', href: '/admin/riset', label: 'Riset', title: 'Riset Terkini Mahasiswa' },
  {
    id: 'dokumentasi',
    href: '/admin/dokumentasi',
    label: 'Dokumentasi',
    title: 'Foto & Dokumentasi Kegiatan GIBEI',
  },
] as const;

export type AdminSectionId = (typeof ADMIN_SECTIONS)[number]['id'];

export function isAdminSection(value: unknown): value is AdminSectionId {
  return ADMIN_SECTIONS.some((section) => section.id === value);
}

export function adminDocumentTitle(section?: readonly string[]): string {
  if (section === undefined) return 'Ringkasan | Admin GIBEI UISI';
  const current = section.length === 1 ? ADMIN_SECTIONS.find((item) => item.id === section[0]) : undefined;
  return `${current?.label ?? 'Halaman tidak ditemukan'} | Admin GIBEI UISI`;
}
