export type LoginCaptcha =
  | { kind: 'turnstile'; siteKey: string }
  | { kind: 'local' }
  | { kind: 'unavailable' };

function loopbackTarget(raw: string | undefined): boolean {
  if (!raw) return false;
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname) &&
      !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash;
  } catch { return false; }
}

/** Pure configuration policy. The server supplies these values, never the form. */
export function resolveLoginCaptcha({
  siteKey, supabaseUrl, localBypass, vercel,
}: { siteKey?: string; supabaseUrl?: string; localBypass?: string; vercel?: string }): LoginCaptcha {
  if (localBypass === '1') {
    // Explicit escape hatch for disposable loopback fixtures, not hosted auth.
    return !vercel && loopbackTarget(supabaseUrl) ? { kind: 'local' } : { kind: 'unavailable' };
  }
  // Official always-pass/fail keys must never become a production bypass.
  if (siteKey && ['1x00000000000000000000AA', '2x00000000000000000000AB',
    '1x00000000000000000000BB', '2x00000000000000000000BB', '3x00000000000000000000FF'].includes(siteKey) &&
    (vercel || !loopbackTarget(supabaseUrl))) return { kind: 'unavailable' };
  if (siteKey && /^[A-Za-z0-9_-]{1,100}$/.test(siteKey)) return { kind: 'turnstile', siteKey };
  return { kind: 'unavailable' };
}
