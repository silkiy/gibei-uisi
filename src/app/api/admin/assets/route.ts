import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin/auth';
import { handleAssetUpload } from '@/lib/admin/asset-upload';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: Request): Promise<Response> {
  return handleAssetUpload(request, {
    requireAdmin,
    createSupabaseServerClient,
    revalidatePath,
  });
}
