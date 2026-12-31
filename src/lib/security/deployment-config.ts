import { storageConnectOrigin } from './policy.ts';
import { resolveLoginCaptcha } from './auth-captcha.ts';

/** Configuration screening only; the provider still verifies key signatures. */
export function isPublishableKey(key: string | undefined): boolean {
  if (!key) return false;
  if (/^sb_publishable_[A-Za-z0-9_-]{20,}$/.test(key)) return true;
  try {
    const parts = key.split('.');
    if (parts.length !== 3) return false;
    const claims = JSON.parse(atob(parts[1].replaceAll('-', '+').replaceAll('_', '/')));
    return claims.role === 'anon';
  } catch { return false; }
}
export function validateDeploymentConfig(env: Record<string, string | undefined>): string[] {
  const issues: string[] = [];
  const origin = storageConnectOrigin(env.NEXT_PUBLIC_SUPABASE_URL);
  if (!origin?.startsWith('https://')) issues.push('SUPABASE_URL_INVALID');
  if (!isPublishableKey(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)) issues.push('PUBLIC_KEY_INVALID');
  if (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY) issues.push('PRIVILEGED_APP_KEY_FORBIDDEN');
  if (env.ADMIN_LOCAL_CAPTCHA_BYPASS) issues.push('LOCAL_BYPASS_FORBIDDEN');
  if (resolveLoginCaptcha({
    siteKey: env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL, vercel: '1'
  }).kind !== 'turnstile') issues.push('CAPTCHA_NOT_PRODUCTION_READY');
  if (!storageConnectOrigin(env.APP_ORIGIN)?.startsWith('https://')) issues.push('APP_ORIGIN_INVALID');
  return issues;
}
