import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin/auth';
import { rejectLegacyAssetUpload } from '@/lib/admin/upload-intent-handlers';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: Request): Promise<Response> {
  return rejectLegacyAssetUpload(request, {
    requireAdmin,
    createSupabaseServerClient,
    revalidatePath,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
  });
}
