import { StatusPage } from '@/components/site/StatusPage';

export default function NotFound() {
  return <StatusPage
    code="404"
    title="Halaman tidak ditemukan"
    message="Halaman yang Anda tuju tidak tersedia. Periksa kembali alamatnya atau kembali ke beranda."
    primaryHref="/"
    primaryLabel="Kembali ke beranda"
  />;
}
