import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin/auth';
import { handleAssetDelete } from '@/lib/admin/asset-upload';
import { rejectLegacyAssetUpload } from '@/lib/admin/upload-intent-handlers';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface AssetRouteParams {
  params: Promise<{ id: string }>;
}

function routeDeps() {
  return { requireAdmin, createSupabaseServerClient, revalidatePath, supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL };
}

export async function PUT(request: Request): Promise<Response> {
  return rejectLegacyAssetUpload(request, routeDeps());
}

export async function DELETE(request: Request, { params }: AssetRouteParams): Promise<Response> {
  const { id } = await params;
  return handleAssetDelete(request, id, routeDeps());
}
