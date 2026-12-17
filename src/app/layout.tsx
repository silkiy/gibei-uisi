import type { Metadata } from 'next';
import localFont from 'next/font/local';
import './globals.css';
// Unmatched routes render outside page CSS entrypoints; preload the shared
// status surface so direct 404 visits have the same styling as access denial.
import '@/components/site/StatusPage.module.css';

const inter = localFont({ src: '../assets/fonts/inter-latin.woff2', variable: '--font-inter', weight: '100 900', display: 'swap' });
const jakarta = localFont({ src: '../assets/fonts/plus-jakarta-sans-latin.woff2', variable: '--font-jakarta', weight: '200 800', display: 'swap' });

export const metadata: Metadata = {
  title: 'GIBEI UISI — Galeri Investasi BEI',
  description: 'Kenali Galeri Investasi BEI UISI, wadah edukasi, literasi, dan riset pasar modal bagi generasi muda di Universitas Internasional Semen Indonesia.',
  icons: { icon: '/images/gibei-mark.jpg' },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className={`${inter.variable} ${jakarta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
