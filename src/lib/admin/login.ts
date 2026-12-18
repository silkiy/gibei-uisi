export function parseLoginInput(form: FormData): { email: string; password: string } | null {
  const fields = ['email', 'password'];
  if ([...form.keys()].some((key) => !fields.includes(key) && !key.startsWith('$ACTION_')) ||
      fields.some((key) => form.getAll(key).length !== 1)) return null;
  const email = form.get('email'), password = form.get('password');
  if (typeof email !== 'string' || typeof password !== 'string' ||
      !email.trim() || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      !password || password.length > 1024) return null;
  return { email: email.trim(), password };
}

export function loginFailureMessage(error: unknown): string {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 429
    ? 'Terlalu banyak percobaan login. Tunggu beberapa saat sebelum mencoba lagi.'
    : 'Email atau password salah.';
}
