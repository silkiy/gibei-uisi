import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { handleUploadFinalize } from '@/lib/admin/upload-intent-handlers';

export const runtime = 'nodejs';
export const maxDuration = 120;
export async function POST(request: Request) {
  return handleUploadFinalize(request, {
    requireAdmin, createSupabaseServerClient, revalidatePath,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL
  });
}
