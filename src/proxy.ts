import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { authCookieOptions, contentSecurityPolicy } from '@/lib/security/policy';
import { resolveLoginCaptcha } from '@/lib/security/auth-captcha';

/** Restore + refresh Supabase Auth cookies; authorization is still checked server-side. */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const adminPath = request.nextUrl.pathname === '/admin' || request.nextUrl.pathname.startsWith('/admin/');
  const captcha = resolveLoginCaptcha({
    siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, localBypass: process.env.ADMIN_LOCAL_CAPTCHA_BYPASS,
    vercel: process.env.VERCEL
  });
  const csp = contentSecurityPolicy(nonce, process.env.NODE_ENV === 'development', {
    storageOrigin: adminPath ? process.env.NEXT_PUBLIC_SUPABASE_URL : undefined,
    turnstile: request.nextUrl.pathname === '/admin/login' && captcha.kind === 'turnstile',
  });
  const requestHeaders = new Headers(request.headers);
  // Overwrite caller-supplied nonce/CSP; they are never a source of trust.
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  function response() {
    requestHeaders.set('cookie', request.headers.get('cookie') ?? '');
    const next = NextResponse.next({ request: { headers: requestHeaders } });
    next.headers.set('Content-Security-Policy', csp);
    if (request.nextUrl.pathname.startsWith('/admin')) next.headers.set('Cache-Control', 'private, no-store');
    return next;
  }
  let supabaseResponse = response();
  // Readiness probes are stateless and must report provider failure themselves,
  // without touching an operator's session or depending on Auth refresh.
  if (request.nextUrl.pathname === '/api/health') return supabaseResponse;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabaseUrl || !supabasePublishableKey) return supabaseResponse;

  const supabase = createServerClient(supabaseUrl, supabasePublishableKey, {
    cookieOptions: authCookieOptions(process.env.NODE_ENV === 'production'),
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = response();
        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });
        Object.entries(headers).forEach(([key, value]) => {
          supabaseResponse.headers.set(key, value);
        });
      },
    },
  });

  // Required by Supabase SSR: refresh expired tokens and sync request/response cookies.
  await supabase.auth.getClaims();

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|fonts/|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
