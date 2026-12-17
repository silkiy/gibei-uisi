import type { SupabaseClient } from '@supabase/supabase-js';
import { projectPublishedDivisions, type DivisionCard } from './divisions.ts';
import { seedDivisions } from './seed.ts';

export function staticDivisions(): DivisionCard[] {
  return projectPublishedDivisions(seedDivisions.map((row) => ({ ...row, sort_order: row.sortOrder })));
}

/** null means unavailable; [] is a successful, intentionally empty publication. */
export async function readPublishedDivisions(client: SupabaseClient): Promise<DivisionCard[] | null> {
  try {
    const { data, error } = await client.from('divisions')
      .select('id,title,description,icon,highlight,status,sort_order')
      .eq('status', 'published').order('sort_order').order('id');
    if (error || !Array.isArray(data)) return null;
    return projectPublishedDivisions(data);
  } catch { return null; }
}

export async function getPublicDivisions(): Promise<DivisionCard[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return staticDivisions();
  const { createClient } = await import('@supabase/supabase-js');
  // Never reuse the authenticated admin client: public rendering cannot see drafts.
  let client: SupabaseClient;
  try {
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store', signal: AbortSignal.timeout(4000) }) },
    });
  } catch { return staticDivisions(); }
  const divisions = await readPublishedDivisions(client);
  if (divisions === null) {
    console.warn('Public divisions source unavailable; using static examples.');
    return staticDivisions();
  }
  return divisions;
}
