import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import { findAssetReferences } from '../../src/lib/admin/assets.ts';

const assetId = '00000000-0000-0000-0000-000000000123';

function makeReferenceSupabase(references: Record<string, string[]> = {}, errorTable?: string) {
  const queries: Array<{ table: string; column?: string; value?: unknown }> = [];
  const supabase = {
    from(table: string) {
      return {
        select() {
          return {
            eq(column: string, value: unknown) {
              queries.push({ table, column, value });
              const resultRows = async () => {
                if (table === 'members' && column === 'photo_asset_id') return references.members ?? [];
                if (table === 'research' && column === 'file_asset_id') return references.researchFile ?? [];
                if (table === 'research' && column === 'cover_asset_id') return references.researchCover ?? [];
                if (table === 'documentation' && column === 'image_asset_id') return references.documentation ?? [];
                if (table === 'documentation' && column === 'image_path') return references.documentationImagePath ?? [];
                if (table === 'assets' && column === 'storage_path') return references.storageAliases ?? [];
                return [];
              };
              return {
                async then(resolve: (value: { data: Array<{ id: string }> | null; error: { message: string } | null }) => void) {
                  if (errorTable === table) {
                    resolve({ data: null, error: { message: 'nope' } });
                    return;
                  }
                  const ids = await resultRows();
                  resolve({ data: ids.map((id) => ({ id })), error: null });
                },
              };
            },
          };
        },
      };
    },
  };
  return { supabase: supabase as unknown as SupabaseClient, queries };
}

test('findAssetReferences checks all content FKs + storage aliases + safe totals', async () => {
  const { supabase, queries } = makeReferenceSupabase({
    members: ['mem-1'],
    researchFile: ['res-1'],
    researchCover: ['res-1', 'res-2'],
    documentation: ['doc-1'],
    storageAliases: [assetId, '00000000-0000-0000-0000-000000000999'],
  });
  const references = await findAssetReferences(supabase, assetId, 'image/asset/file.png');
  assert.deepEqual(references, {
    members: 1,
    researchFile: 1,
    researchCover: 2,
    documentation: 1,
    documentationImagePath: 0,
    storageReferences: 1,
    total: 6,
  });
  const checked = queries.map((query) => `${query.table}.${query.column}`).sort();
  assert.ok(checked.includes('members.photo_asset_id'));
  assert.ok(checked.includes('research.file_asset_id'));
  assert.ok(checked.includes('research.cover_asset_id'));
  assert.ok(checked.includes('documentation.image_asset_id'));
  assert.ok(checked.includes('assets.storage_path'));
  assert.ok(queries.some((query) => query.value === assetId));
});

test('documentation image_path storage references block delete + deduplicate document references', async () => {
  const { supabase } = makeReferenceSupabase({ documentationImagePath: ['doc-1'] });
  const references = await findAssetReferences(supabase, assetId, 'image/asset/file.png');
  assert.equal(references.documentation, 1);
  assert.equal(references.total, 1);

  const both = makeReferenceSupabase({ documentation: ['doc-1'], documentationImagePath: ['doc-1'] }).supabase;
  const deduplicated = await findAssetReferences(both, assetId, 'image/asset/file.png');
  assert.equal(deduplicated.documentation, 1);
  assert.equal(deduplicated.total, 1);
});

test('null + malformed + missing query data fail closed + query error fails closed', async () => {
  for (const data of [null, undefined, {}, 'x', 1, [null], [{}]]) {
    const supabase = {
      from() {
        return {
          select() {
            return {
              eq() {
                return {
                  async then(resolve: (value: { data: unknown; error: null }) => void) {
                    resolve({ data, error: null });
                  },
                };
              },
            };
          },
        };
      },
    } as unknown as SupabaseClient;
    await assert.rejects(() => findAssetReferences(supabase, assetId, 'image/asset/file.png'), /Reference check failed/);
  }
});

test('unreferenced asset returns zeros; query error fails closed', async () => {
  const { supabase } = makeReferenceSupabase();
  assert.deepEqual(await findAssetReferences(supabase, assetId, 'image/asset/file.png'), {
    members: 0,
    researchFile: 0,
    researchCover: 0,
    documentation: 0,
    documentationImagePath: 0,
    storageReferences: 0,
    total: 0,
  });

  const failing = makeReferenceSupabase({}, 'members').supabase;
  await assert.rejects(() => findAssetReferences(failing, assetId, 'image/asset/file.png'), /Reference check failed/);
});
