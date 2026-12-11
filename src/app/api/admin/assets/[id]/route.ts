import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin/auth';
import { handleAssetDelete, handleAssetReplace } from '@/lib/admin/asset-upload';
import { createSupabaseServerClient } from '@/lib/supabase/server';

interface AssetRouteParams {
  params: Promise<{ id: string }>;
}

function routeDeps() {
  return { requireAdmin, createSupabaseServerClient, revalidatePath };
}

export async function PUT(request: Request, { params }: AssetRouteParams): Promise<Response> {
  const { id } = await params;
  return handleAssetReplace(request, id, routeDeps());
}

export async function DELETE(request: Request, { params }: AssetRouteParams): Promise<Response> {
  const { id } = await params;
  return handleAssetDelete(request, id, routeDeps());
}
