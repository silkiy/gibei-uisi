import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDivisionInput, divisionInputFromForm, projectPublishedDivisions, mutateDivision } from '../../src/lib/admin/divisions.ts';
import { readPublishedDivisions, staticDivisions } from '../../src/lib/admin/public-divisions.ts';
import { seedDivisions } from '../../src/lib/admin/seed.ts';
import type { SupabaseClient } from '@supabase/supabase-js';

const input = { title: '  Research  ', description: 'Kajian pasar modal.', icon: 'search', highlight: true, status: 'draft', sort_order: 20 };
const row = (id: string, status = 'published', sort_order = 20) => ({
  id, title: 'Research', description: 'Kajian pasar modal.', icon: 'search',
  highlight: false, status, sort_order, updated_at: '2026-12-15T00:00:00.000Z',
  owner_admin_id: 'private', created_at: 'private',
});

test('division validator trims text and accepts only editable fields', () => {
  assert.deepEqual(parseDivisionInput(input), { ...input, title: 'Research' });
  for (const field of ['id', 'owner_admin_id', 'created_at', 'updated_at', 'sectionTitle', '__proto__']) {
    assert.equal(parseDivisionInput({ ...input, [field]: 'injected' }), null);
  }
});

test('division validator rejects malformed, unsafe and out-of-range content', () => {
  for (const patch of [
    { title: '' }, { title: 'a'.repeat(161) }, { description: 'a'.repeat(2001) },
    { description: '<script>alert(1)</script>' }, { title: 'x\u0000y' },
    { icon: '<svg>' }, { icon: 'toString' }, { highlight: 'true' },
    { status: 'review' }, { sort_order: -1 }, { sort_order: 0.5 },
    { sort_order: 2147483648 }, { sort_order: NaN },
  ]) assert.equal(parseDivisionInput({ ...input, ...patch }), null);
  assert.equal(parseDivisionInput(null), null);
  assert.equal(parseDivisionInput([]), null);
});

test('form parser rejects extra/duplicate keys, files and coerced invalid values', () => {
  const form = () => {
    const result = new FormData();
    for (const [key, value] of Object.entries(input)) result.set(key, key === 'highlight' ? 'on' : String(value));
    return result;
  };
  assert.deepEqual(divisionInputFromForm(form()), parseDivisionInput(input));
  for (const [key, value] of [['id', 'caller'], ['sort_order', '1e2'], ['highlight', 'true']] as const) {
    const invalid = form(); invalid.set(key, value);
    assert.equal(divisionInputFromForm(invalid), null);
  }
  const duplicate = form(); duplicate.append('title', 'second');
  assert.equal(divisionInputFromForm(duplicate), null);
  const file = form(); file.set('title', new File(['a'], 'a.txt'));
  assert.equal(divisionInputFromForm(file), null);
});

test('public read distinguishes unavailable from intentional empty and applies published filter', async () => {
  for (const [data, error] of [[[], null], [[row('one'), row('private', 'draft')], null], [null, { message: 'private' }]] as const) {
    const filters: unknown[] = [];
    const query = {
      select() { return query; },
      eq(...args: unknown[]) { filters.push(args); return query; },
      order() { return query; },
      then(resolve: (result: unknown) => unknown) { return Promise.resolve({ data, error }).then(resolve); },
    };
    const client = { from: () => query } as unknown as SupabaseClient;
    const result = await readPublishedDivisions(client);
    assert.deepEqual(filters, [['status', 'published']]);
    assert.equal(result?.length ?? null, error ? null : data?.length ? 1 : 0);
  }
  assert.equal(staticDivisions().length, 8);
});

test('public division projection drops drafts and private fields and sorts deterministically', () => {
  const result = projectPublishedDivisions([row('z'), row('draft', 'draft', 0), row('a'), row('first', 'published', 0)]);
  assert.deepEqual(result.map((division) => division.id), ['first', 'a', 'z']);
  assert.deepEqual(Object.keys(result[0]).sort(), ['description', 'highlight', 'icon', 'id', 'sortOrder', 'title']);
  assert.deepEqual(projectPublishedDivisions([]), []);
});

test('public projection rejects malformed rows rather than rendering unknown icons or markup', () => {
  assert.throws(() => projectPublishedDivisions([{ ...row('x'), icon: 'unknown' }]));
  assert.throws(() => projectPublishedDivisions([{ ...row('x'), title: '<b>unsafe</b>' }]));
});

test('seed projection retains eight cards and only Strategy highlighted', () => {
  const result = projectPublishedDivisions(seedDivisions.map((division) => ({
    ...division, sort_order: division.sortOrder,
  })));
  assert.equal(result.length, 8);
  assert.deepEqual(result.filter((division) => division.highlight).map((division) => division.title), ['Strategy']);
});

function database(options: { denied?: boolean; error?: boolean; missing?: boolean } = {}) {
  const writes: unknown[] = [];
  const filters: unknown[] = [];
  const query = {
    insert(value: unknown) { writes.push(value); return query; },
    update(value: unknown) { writes.push(value); return query; },
    delete() { writes.push('delete'); return query; },
    eq(key: string, value: unknown) { filters.push([key, value]); return query; },
    select() { return query; },
    async maybeSingle() {
      return { data: options.missing ? null : { id: 'division-id' }, error: options.error ? { message: 'private failure' } : null };
    },
  };
  const client = { from() { return query; } } as unknown as SupabaseClient;
  const paths: string[] = [];
  const dependencies = {
    client,
    async authorize() { if (options.denied) throw new Error('private auth'); },
    revalidate(path: string) { paths.push(path); },
  };
  return { dependencies, writes, filters, paths };
}

test('division mutation denies unauthorized and malformed writes before database access', async () => {
  const denied = database({ denied: true });
  assert.equal((await mutateDivision({ operation: 'create', input }, denied.dependencies)).ok, false);
  assert.deepEqual(denied.writes, []);
  const invalid = database();
  assert.equal((await mutateDivision({ operation: 'create', input: { ...input, id: 'caller' } }, invalid.dependencies)).ok, false);
  assert.deepEqual(invalid.writes, []);
});

test('create generates ID and writes only editable fields, then revalidates public and admin', async () => {
  const state = database();
  assert.equal((await mutateDivision({ operation: 'create', input }, state.dependencies)).ok, true);
  const written = state.writes[0] as Record<string, unknown>;
  assert.match(written.id as string, /^div-[0-9a-f-]{36}$/);
  assert.equal(written.title, 'Research');
  assert.equal('created_at' in written, false);
  assert.equal('owner_admin_id' in written, false);
  assert.deepEqual(state.paths, ['/', '/admin/divisi']);
});

test('edit and delete compare the original timestamp and reject stale/not-found results', async () => {
  for (const operation of ['update', 'delete'] as const) {
    const state = database({ missing: true });
    const result = await mutateDivision({ operation, id: 'div-research', version: row('x').updated_at, input }, state.dependencies);
    assert.equal(result.ok, false);
    assert.deepEqual(state.filters, [['id', 'div-research'], ['updated_at', row('x').updated_at]]);
    assert.deepEqual(state.paths, []);
  }
});

test('database failures are safe and cache failures report saved partial outcomes', async () => {
  const state = database({ error: true });
  const result = await mutateDivision({ operation: 'create', input }, state.dependencies);
  assert.equal(result.ok, false);
  assert.doesNotMatch(result.message, /private/);
  const saved = database();
  saved.dependencies.revalidate = () => { throw new Error('private cache'); };
  const partial = await mutateDivision({ operation: 'create', input }, saved.dependencies);
  assert.equal(partial.ok, true);
  assert.match(partial.message, /tersimpan/);
  assert.doesNotMatch(partial.message, /private/);
});
