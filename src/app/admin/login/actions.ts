'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/admin/auth';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { parseLoginInput, loginFailureMessage } from '@/lib/admin/login';
import { resolveLoginCaptcha } from '@/lib/security/auth-captcha';

export interface AdminActionState {
  error?: string;
  success?: string;
}

export async function login(_previousState: AdminActionState, formData: FormData): Promise<AdminActionState> {
  const captcha = resolveLoginCaptcha({
    siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, localBypass: process.env.ADMIN_LOCAL_CAPTCHA_BYPASS,
    vercel: process.env.VERCEL
  });
  if (captcha.kind === 'unavailable') return { error: 'Login belum tersedia. Hubungi pengelola untuk memeriksa konfigurasi keamanan.' };
  const credentials = parseLoginInput(formData, { requireCaptcha: captcha.kind === 'turnstile' });
  if (!credentials) return { error: 'Data login tidak valid.' };

  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signInWithPassword(credentials);
    if (error) return { error: loginFailureMessage(error) };

    try {
      await requireAdmin();
    } catch {
      try {
        await supabase.auth.signOut();
      } catch {
        // No session details or database errors are exposed.
      }
      return { error: 'Akun ini tidak memiliki akses admin.' };
    }
  } catch {
    return { error: 'Login belum dapat diproses.' };
  }

  revalidatePath('/admin');
  redirect('/admin');
}

export async function logout(): Promise<void> {
  try {
    await requireAdmin();
  } catch {
    redirect('/admin/login');
  }

  let logoutSucceeded = true;
  try {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.signOut();
    logoutSucceeded = !error;
  } catch {
    logoutSucceeded = false;
  }

  if (!logoutSucceeded) redirect('/admin/login?error=logout');

  revalidatePath('/admin');
  redirect('/admin/login');
}
