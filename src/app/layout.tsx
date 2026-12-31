import type { Metadata } from 'next';
import { connection } from 'next/server';
import { SITE_FONTS } from '@/content/site-fonts.mjs';
import './globals.css';
// Unmatched routes render outside page CSS entrypoints; preload the shared
// status surface so direct 404 visits have the same styling as access denial.
import '@/components/site/StatusPage.module.css';

export const metadata: Metadata = {
  title: 'GIBEI UISI — Galeri Investasi BEI',
  description: 'Kenali Galeri Investasi BEI UISI, wadah edukasi, literasi, dan riset pasar modal bagi generasi muda di Universitas Internasional Semen Indonesia.',
  icons: { icon: '/images/gibei-mark.jpg' },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  // Per-request CSP nonces must never be baked into statically generated HTML.
  await connection();
  return (
    <html lang="id">
      <head>
        {SITE_FONTS.map(({ href }) => (
          <link key={href} rel="preload" href={href} as="font" type="font/woff2" crossOrigin="anonymous" />
        ))}
      </head>
      <body>{children}</body>
    </html>
  );
}
