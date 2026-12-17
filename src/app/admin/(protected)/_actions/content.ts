'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { contentInputFromForm, isContentSection, type ContentSection } from '@/lib/admin/editorial-validation';
import { mutateContent, type ContentResult } from '@/lib/admin/editorial-records';

export async function saveContent(
  section: ContentSection, id: string | null, version: string | null,
  _previous: ContentResult, form: FormData,
): Promise<ContentResult> {
  try {
    const client = await createSupabaseServerClient();
    await requireAdmin(client);
    if (!isContentSection(section)) return { ok: false, message: 'Bagian tidak valid.' };
    return mutateContent(section, {
      operation: id === null ? 'create' : 'update', id: id ?? undefined,
      version: version ?? undefined, input: contentInputFromForm(section, form),
    }, { client, authorize: () => requireAdmin(client), revalidate: revalidatePath });
  } catch { return { ok: false, message: 'Akses ditolak atau permintaan tidak dapat diproses. Periksa sesi login.' }; }
}

export async function deleteContent(
  section: ContentSection, id: string, version: string,
  _previous: ContentResult, form: FormData,
): Promise<ContentResult> {
  try {
    const client = await createSupabaseServerClient();
    await requireAdmin(client);
    if (!isContentSection(section) || [...form.keys()].length) return { ok: false, message: 'Permintaan hapus tidak valid.' };
    return mutateContent(section, { operation: 'delete', id, version },
      { client, authorize: () => requireAdmin(client), revalidate: revalidatePath });
  } catch { return { ok: false, message: 'Akses ditolak atau permintaan tidak dapat diproses. Periksa sesi login.' }; }
}
