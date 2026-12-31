import type { SupabaseClient } from '@supabase/supabase-js';

export async function readinessResponse(createClient: () => SupabaseClient): Promise<Response> {
  let ready = false;
  try {
    const client = createClient();
    const results = await Promise.all(['divisions', 'members', 'research', 'documentation', 'assets'].map(
      (table) => client.from(table).select('id').limit(1)));
    ready = results.every((result) => !result.error && Array.isArray(result.data));
  } catch { /* Public output is deliberately generic, never a provider error. */ }
  return Response.json({ status: ready ? 'ok' : 'unavailable' }, {
    status: ready ? 200 : 503,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' }
  });
}
