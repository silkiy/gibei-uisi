import test from 'node:test';
import assert from 'node:assert/strict';
import { parseContentInput, contentInputFromForm, safeHttpsUrl } from '../../src/lib/admin/editorial-validation.ts';

const image = '11111111-1111-4111-8111-111111111111';
const base = { status: 'draft', sort_order: 10 };
const member = { ...base, name: ' Nama ', role: 'Ketua', photo_asset_id: null };
const research = { ...base, category: 'Kajian', date: '2026-12-15', title: 'Riset', description: 'Deskripsi', author: 'Tim', action_label: 'Baca', link_url: null, file_asset_id: null, cover_asset_id: null };
const documentation = { ...base, image_asset_id: image, image_path: null, alt: 'Foto komunitas', caption: null };

test('member input is trimmed, optional photo is normalized and system keys rejected', () => {
  assert.equal(parseContentInput('pengurus', member)?.name, 'Nama');
  assert.equal(parseContentInput('pengurus', { ...member, photo_asset_id: image })?.photo_asset_id, image);
  for (const extra of ['id', 'created_at', 'updated_at', 'owner_admin_id', 'sectionTitle', 'is_public', 'review']) {
    assert.equal(parseContentInput('pengurus', { ...member, [extra]: 'bad' }), null);
  }
  for (const patch of [{ name: '' }, { role: '<b>Ketua</b>' }, { photo_asset_id: '../x' }, { sort_order: -1 }, { status: 'review' }]) {
    assert.equal(parseContentInput('pengurus', { ...member, ...patch }), null);
  }
});

test('research validates real date-only, strict HTTPS, exclusive destination and text limits', () => {
  assert.ok(parseContentInput('riset', research));
  assert.ok(parseContentInput('riset', { ...research, file_asset_id: image }));
  assert.ok(parseContentInput('riset', { ...research, link_url: 'https://example.com/riset?q=1' }));
  for (const patch of [{ date: '2026-02-29' }, { date: '2026-12-15T00:00:00Z' },
    { link_url: 'javascript:alert(1)' }, { link_url: 'https://user:pass@example.com' },
    { link_url: 'https://example.com', file_asset_id: image }, { title: 'x'.repeat(501) },
    { cover_asset_id: 'bad' }, { disclaimer: 'replace' }, { link_url: false }, { link_url: 0 }]) {
    assert.equal(parseContentInput('riset', { ...research, ...patch }), null);
  }
});

test('outgoing link validator rejects schemes, malformed authority, whitespace and parser ambiguity', () => {
  for (const url of ['http://example.com', 'https://', 'https:example.com', '//example.com',
    'data:text/html,x', 'https://a\\b', 'https://example.com\n', 'https://exa mple.com', 'https://example.com/%0a']) {
    assert.equal(safeHttpsUrl(url), null);
  }
  assert.equal(safeHttpsUrl('https://example.com/a'), 'https://example.com/a');
});

test('documentation requires a safe source, meaningful alt, and optional bounded caption', () => {
  assert.ok(parseContentInput('dokumentasi', documentation));
  assert.ok(parseContentInput('dokumentasi', { ...documentation, image_asset_id: null, image_path: '/images/hero-community-v3.png' }));
  for (const patch of [{ alt: '' }, { image_asset_id: null }, { image_path: '/images/../secret' },
    { image_path: 'https://arbitrary.example/x.png' }, { caption: '<script>x</script>' },
    { caption: 'x'.repeat(1001) }, { title: 'not an event' }]) {
    assert.equal(parseContentInput('dokumentasi', { ...documentation, ...patch }), null);
  }
});

test('form parser rejects duplicates, unknown keys, files and numeric coercion tricks', () => {
  const form = () => {
    const data = new FormData();
    for (const [key, value] of Object.entries(member)) data.set(key, value === null ? '' : String(value));
    return data;
  };
  assert.ok(contentInputFromForm('pengurus', form()));
  for (const [key, value] of [['sort_order', '1e3'], ['owner_admin_id', image], ['photo_asset_id', 'x']]) {
    const data = form(); data.set(key, value);
    assert.equal(contentInputFromForm('pengurus', data), null);
  }
  const duplicate = form(); duplicate.append('name', 'again');
  assert.equal(contentInputFromForm('pengurus', duplicate), null);
  const file = form(); file.set('name', new File(['x'], 'x.txt'));
  assert.equal(contentInputFromForm('pengurus', file), null);
});
