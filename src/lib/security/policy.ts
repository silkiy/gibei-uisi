/** Auth is maintained exclusively by server clients, not browser token storage. */
export function authCookieOptions(production: boolean) {
  return { httpOnly: true, secure: production, sameSite: 'lax' as const, path: '/' };
}

/** Next reads the nonce from the forwarded CSP to annotate its framework scripts. */
export function contentSecurityPolicy(nonce: string, development: boolean): string {
  if (!/^[A-Za-z0-9+/=_-]{8,128}$/.test(nonce)) throw new Error('Invalid CSP nonce');
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ''}`,
    // Next Image and responsive components use style attributes; no inline scripts.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${development ? ' ws: wss:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}
