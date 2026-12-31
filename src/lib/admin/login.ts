export function parseLoginInput(
  form: FormData,
  { requireCaptcha = false }: { requireCaptcha?: boolean } = {},
): { email: string; password: string; options?: { captchaToken: string } } | null {
  const fields = ['email', 'password', 'captchaToken'];
  if ([...form.keys()].some((key) => !fields.includes(key) && !key.startsWith('$ACTION_')) ||
      ['email', 'password'].some((key) => form.getAll(key).length !== 1) ||
      form.getAll('captchaToken').length > 1) return null;
  const email = form.get('email'), password = form.get('password');
  if (typeof email !== 'string' || typeof password !== 'string' ||
      !email.trim() || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      !password || password.length > 1024) return null;
  const captchaToken = form.get('captchaToken');
  if (captchaToken === null) return requireCaptcha ? null : { email: email.trim(), password };
  if (typeof captchaToken !== 'string' || !captchaToken || captchaToken.length > 2048 ||
      /[\s\u0000-\u001f\u007f]/.test(captchaToken)) return null;
  return { email: email.trim(), password, options: { captchaToken } };
}

export function loginFailureMessage(error: unknown): string {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 429
    ? 'Terlalu banyak percobaan login. Tunggu beberapa saat sebelum mencoba lagi.'
    : 'Email atau password salah.';
}
