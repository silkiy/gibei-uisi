import { createClient } from '@supabase/supabase-js';
import { readinessResponse } from '@/lib/security/readiness';
import { isPublishableKey } from '@/lib/security/deployment-config';
import { storageConnectOrigin } from '@/lib/security/policy';

export const runtime = 'nodejs';
export async function GET() {
  return readinessResponse(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key || !storageConnectOrigin(url) || !isPublishableKey(key)) throw new Error('Not configured');
    return createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(4000) }) }
    });
  });
}
