import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { SITE_FONTS } from '../../src/content/site-fonts.mjs';

export async function checkFontLoading(page, response, baseURL) {
  const header = response.headers().link ?? '';
  const preloads = await page.locator('link[rel="preload"][as="font"]').evaluateAll((links) => links.map((link) => link.href));
  const resources = await page.evaluate(() => performance.getEntriesByType('resource')
    .filter((entry) => new URL(entry.name).pathname.endsWith('.woff2'))
    .map((entry) => ({ url: entry.name, initiator: entry.initiatorType, start: entry.startTime })));
  assert.equal(resources.length, SITE_FONTS.length, 'Each local font must download once, without duplicate CSS/preload URLs');
  assert.doesNotMatch(response.headers()['cache-control'] ?? '', /immutable|public/i, 'Font caching must not apply to dynamic HTML');
  for (const { href } of SITE_FONTS) {
    const url = new URL(href, baseURL).href;
    assert.ok(header.includes(href) || preloads.includes(url), `Font needs an early preload: ${href}`);
    assert.equal(resources.filter((entry) => entry.url === url).length, 1);
    const font = await page.request.get(url);
    assert.equal(font.status(), 200);
    assert.match(font.headers()['content-type'] ?? '', /^font\/woff2(?:;|$)/);
    assert.match(font.headers()['cache-control'] ?? '', /public, max-age=31536000, immutable/);
    assert.equal(font.headers()['set-cookie'], undefined, 'Public fonts must not refresh Auth sessions');
    const fingerprint = createHash('sha256').update(await font.body()).digest('hex').slice(0, 12);
    assert.ok(href.endsWith(`-${fingerprint}.woff2`), 'Immutable font URL must match its content fingerprint');
    const cached = await page.request.get(url, { headers: { 'If-None-Match': font.headers().etag } });
    assert.equal(cached.status(), 304, 'Font conditional requests should reuse cached bytes');
  }
  return resources;
}
