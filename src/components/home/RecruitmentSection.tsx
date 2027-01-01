import { Icon } from '@/components/site/Icon';

export function RecruitmentSection() {
  return (
    <section
      className="section recruitment-section"
      id="rekrutmen"
      aria-labelledby="recruitment-title"
      tabIndex={-1}
    >
      <div className="container">
        <div className="recruitment-card">
          <p className="tag">
            <Icon name="users" />
            Bertumbuh bersama GIBEI UISI
          </p>
          <h2 id="recruitment-title">Bergabung Bersama Pengurus GIBEI UISI</h2>
          <p>
            Asah kompetensi analisis pasar modal, kembangkan kepemimpinan organisasi, dan bangun
            koneksi langsung dengan regulator serta industri finansial nasional.
          </p>
          <p className="recruitment-note" id="recruitment-note">
            Rekrutmen pengurus belum dibuka. Jadwal, persyaratan, dan tautan pendaftaran belum tersedia.
          </p>
        </div>
      </div>
    </section>
  );
}
