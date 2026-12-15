export interface NavigationItem {
  id: string;
  label: string;
}

export const INITIAL_ACTIVE_SECTION_ID = 'beranda';
export const DESKTOP_NAV_MIN_WIDTH_PX = 1200;

export const navigation: NavigationItem[] = [
  { id: INITIAL_ACTIVE_SECTION_ID, label: 'Beranda' },
  { id: 'tentang', label: 'Tentang' },
  { id: 'divisi', label: 'Divisi' },
  { id: 'pengurus', label: 'Pengurus' },
  { id: 'publikasi', label: 'Publikasi & Riset' },
  { id: 'kegiatan', label: 'Kegiatan' },
  { id: 'rekrutmen', label: 'Rekrutmen' },
  { id: 'kontak', label: 'Kontak' },
];
