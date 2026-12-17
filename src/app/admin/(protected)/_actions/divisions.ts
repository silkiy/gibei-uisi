'use server';

import { revalidatePath } from 'next/cache';
import { requireAdmin } from '@/lib/admin/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { divisionInputFromForm, mutateDivision, type DivisionResult } from '@/lib/admin/divisions';

async function execute(operation: 'create' | 'update' | 'delete', form: FormData, id?: string, version?: string): Promise<DivisionResult> {
  try {
    const client = await createSupabaseServerClient();
    if (operation === 'delete' && [...form.keys()].length !== 0) {
      // Authorization remains mandatory even on malformed requests.
      await requireAdmin(client);
      return { ok: false, message: 'Permintaan hapus tidak valid.' };
    }
    return await mutateDivision({
      operation, id, version, input: operation === 'delete' ? undefined : divisionInputFromForm(form),
    }, { client, authorize: () => requireAdmin(client), revalidate: revalidatePath });
  } catch {
    return { ok: false, message: 'Permintaan tidak dapat diproses. Periksa sesi login dan coba lagi.' };
  }
}

export async function createDivision(_previous: DivisionResult, form: FormData): Promise<DivisionResult> {
  return execute('create', form);
}

export async function updateDivision(id: string, version: string, _previous: DivisionResult, form: FormData): Promise<DivisionResult> {
  return execute('update', form, id, version);
}

export async function deleteDivision(id: string, version: string, _previous: DivisionResult, form: FormData): Promise<DivisionResult> {
  return execute('delete', form, id, version);
}
