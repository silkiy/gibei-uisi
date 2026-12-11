import { requireAdmin } from '@/lib/admin/auth';
import { serveAsset } from '@/lib/admin/assets';
import { createSupabaseServerClient } from '@/lib/supabase/server';

function denied(): Response {
  return new Response('Not found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

/** Protected + public-safe asset serving; no raw storage paths + no signed URLs returned. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    let isAdmin = false;
    try {
      await requireAdmin();
      isAdmin = true;
    } catch {
      // Anonymous + non-admin can only receive separately verified published assets.
    }

    const supabase = await createSupabaseServerClient();
    const response = await serveAsset(supabase, id, { isAdmin });
    return response ?? denied();
  } catch {
    return denied();
  }
}
