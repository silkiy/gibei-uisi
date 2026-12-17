import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readResearchArticle } from '../../src/lib/admin/research-articles.ts';
import { readPublicContent } from '../../src/lib/admin/public-content.ts';

const row = { id: 'res-test', status: 'published', sort_order: 0, category: 'Kajian', date: '2026-12-17',
  title: 'Judul', description: 'Ringkasan', author: 'Tim', action_label: 'Sumber',
  link_url: 'https://example.com/source', file_asset_id: null, cover_asset_id: null, article_body: 'Satu.\n\nDua.',
  owner_admin_id: 'private', created_at: 'private' };
function client(data: unknown = row, error: unknown = null) {
  const calls: unknown[] = [];
  const query = { select(value: string) { calls.push(value); return query; },
    eq(...args: unknown[]) { calls.push(args); return query; }, order() { return query; },
    async maybeSingle() { return { data, error }; },
    then(resolve: (value: unknown) => unknown) { return Promise.resolve({ data: [], error }).then(resolve); } };
  return { calls, value: { from() { return query; } } as unknown as SupabaseClient };
}
test('detail explicitly filters published/id and strips private fields', async () => {
  const fake = client();
  const result = await readResearchArticle(fake.value, row.id);
  assert.equal(result.kind, 'found');
  if (result.kind !== 'found') return;
  assert.equal(result.article.body, row.article_body);
  assert.equal(result.article.href, row.link_url);
  assert.equal('owner_admin_id' in result.article, false);
  assert.equal('created_at' in result.article, false);
  assert.ok(fake.calls.some((call) => JSON.stringify(call) === '["status","published"]'));
  assert.ok(fake.calls.some((call) => JSON.stringify(call) === '["id","res-test"]'));
});
test('missing, invalid and draft articles never produce an article DTO', async () => {
  assert.deepEqual(await readResearchArticle(client(null).value, row.id), { kind: 'missing' });
  assert.deepEqual(await readResearchArticle(client({ ...row, status: 'draft' }).value, row.id), { kind: 'missing' });
  const fake = client();
  assert.deepEqual(await readResearchArticle(fake.value, '../private'), { kind: 'missing' });
  assert.deepEqual(fake.calls, []);
});
test('source failures are distinct from missing and do not expose provider errors', async () => {
  const result = await readResearchArticle(client(null, { message: 'private database detail' }).value, row.id);
  assert.deepEqual(result, { kind: 'unavailable' });
  assert.deepEqual(await readResearchArticle(client({ ...row, article_body: 123 }).value, row.id), { kind: 'unavailable' });
});
test('legacy body is nullable and list query never selects article body', async () => {
  const result = await readResearchArticle(client({ ...row, article_body: null }).value, row.id);
  assert.equal(result.kind, 'found');
  if (result.kind === 'found') assert.equal(result.article.body, null);
  const fake = client();
  await readPublicContent(fake.value, 'riset');
  assert.equal((fake.calls[0] as string).includes('article_body'), false);
});
