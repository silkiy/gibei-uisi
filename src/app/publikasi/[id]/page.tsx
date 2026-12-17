import type { Metadata } from 'next';
import { cache } from 'react';
import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { getResearchArticle } from '@/lib/admin/research-articles';
import { ResearchArticlePage } from '@/components/site/ResearchArticlePage';

const read = cache(getResearchArticle);
type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const result = await read((await params).id);
  if (result.kind !== 'found') return { title: 'Publikasi tidak tersedia — GIBEI UISI', robots: { index: false, follow: false } };
  return { title: `${result.article.title} — GIBEI UISI`, description: result.article.description };
}

export default async function PublicationDetail({ params }: Props) {
  await connection();
  const result = await read((await params).id);
  if (result.kind === 'missing') notFound();
  if (result.kind === 'unavailable') throw new Error('Published article source unavailable.');
  return <ResearchArticlePage article={result.article} />;
}
