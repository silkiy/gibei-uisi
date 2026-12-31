/** Auth is maintained exclusively by server clients, not browser token storage. */
export function authCookieOptions(production: boolean) {
  return { httpOnly: true, secure: production, sameSite: 'lax' as const, path: '/' };
}

export function storageConnectOrigin(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname)))) return undefined;
    return url.origin;
  } catch { return undefined; }
}

/** Next reads the nonce from the forwarded CSP to annotate its framework scripts. */
export function contentSecurityPolicy(nonce: string, development: boolean,
  { storageOrigin, turnstile = false }: { storageOrigin?: string; turnstile?: boolean } = {},
): string {
  if (!/^[A-Za-z0-9+/=_-]{8,128}$/.test(nonce)) throw new Error('Invalid CSP nonce');
  const storage = storageConnectOrigin(storageOrigin);
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    // Next Image and responsive components use style attributes; no inline scripts.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${storage ? ` ${storage}` : ''}${turnstile ? ' https://challenges.cloudflare.com' : ''}${development ? ' ws: wss:' : ''}`,
    ...(turnstile ? ['frame-src https://challenges.cloudflare.com'] : []),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
