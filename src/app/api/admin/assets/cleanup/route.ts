import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin/auth';
import { handleAssetCleanup } from '@/lib/admin/asset-upload';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function POST(request: Request): Promise<Response> {
  return handleAssetCleanup(request, { requireAdmin, createSupabaseServerClient, revalidatePath });
}
