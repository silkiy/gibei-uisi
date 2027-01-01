import { Brand } from './Brand';
import { siteContact } from '@/content/site-contact';
import { SITE_LOCATION } from '@/content/site-location';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-about">
          <Brand compact />
          <p>
            Pusat literasi, edukasi, dan inklusi pasar modal civitas akademika di lingkungan
            Universitas Internasional Semen Indonesia, Gresik.
          </p>
          <p className="footer-location">
            {SITE_LOCATION.campus}, {SITE_LOCATION.address}, {SITE_LOCATION.city}
            <br />
            {siteContact.notice}
          </p>
        </div>
        <nav aria-label="Navigasi footer">
          <h2>Navigasi</h2>
          <ul>
            <li>
              <a href="#beranda">Beranda</a>
            </li>
            <li>
              <a href="#tentang">Tentang Kami</a>
            </li>
            <li>
              <a href="#divisi">Divisi</a>
            </li>
            <li>
              <a href="#publikasi">Publikasi &amp; Riset</a>
            </li>
            <li>
              <a href="#kegiatan">Kegiatan SPM</a>
            </li>
            <li>
              <a href="#kontak">Kontak</a>
            </li>
          </ul>
        </nav>
        <div>
          <h2>Media Sosial</h2>
          {siteContact.socialAccounts.length > 0 && <ul className="social-list">
            {siteContact.socialAccounts.map((account) => (
              <li key={account.name}>{account.name}</li>
            ))}
          </ul>}
          <p className="social-note">{siteContact.notice}</p>
        </div>
      </div>
      <div className="footer-bottom">
        <div className="container">
          <p>© 2026 Galeri Investasi BEI UISI.</p>
          <div>
            <a href="#disclaimer">Disclaimer Edukasi</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
