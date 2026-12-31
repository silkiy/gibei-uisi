import { headers } from "next/headers";
import type { Metadata } from "next";
import { resolveLoginCaptcha } from "@/lib/security/auth-captcha";
import AdminLoginForm from "./LoginForm";

export const metadata: Metadata = { title: 'Masuk ke admin | GIBEI UISI' };

export default async function AdminLoginPage() {
  const captcha = resolveLoginCaptcha({
    siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    localBypass: process.env.ADMIN_LOCAL_CAPTCHA_BYPASS,
    vercel: process.env.VERCEL,
  });
  return (
    <AdminLoginForm
      captcha={captcha}
      nonce={(await headers()).get("x-nonce") ?? undefined}
    />
  );
}
