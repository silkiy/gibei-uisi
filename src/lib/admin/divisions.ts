import type { SupabaseClient } from '@supabase/supabase-js';
import type { IconName } from '../../components/site/Icon';
import type { PublicDivision } from './contracts';

export const DIVISION_ICONS = [
  'arrow', 'menu', 'close', 'book', 'chart', 'trophy', 'pen', 'wallet', 'trend',
  'search', 'badge', 'handshake', 'calendar', 'message', 'clock', 'pin', 'users',
  'building', 'school', 'bank', 'devices',
] as const satisfies readonly IconName[];

export interface DivisionInput {
  title: string;
  description: string;
  icon: IconName;
  highlight: boolean;
  status: 'draft' | 'published';
  sort_order: number;
}

const fields = ['title', 'description', 'icon', 'highlight', 'status', 'sort_order'];
const plainText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max &&
  !/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);

export function parseDivisionInput(value: unknown): DivisionInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (Object.keys(data).some((key) => !fields.includes(key))) return null;
  if (!plainText(data.title, 160) || !plainText(data.description, 2000) ||
      !DIVISION_ICONS.some((icon) => icon === data.icon) ||
      typeof data.highlight !== 'boolean' ||
      (data.status !== 'draft' && data.status !== 'published') ||
      typeof data.sort_order !== 'number' || !Number.isInteger(data.sort_order) ||
      data.sort_order < 0 || data.sort_order > 2147483647) return null;
  return {
    title: data.title.trim(), description: data.description.trim(),
    icon: data.icon as IconName, highlight: data.highlight,
    status: data.status, sort_order: data.sort_order,
  };
}

export function divisionInputFromForm(form: FormData): DivisionInput | null {
  const keys = [...form.keys()];
  if (keys.some((key) => !fields.includes(key)) || new Set(keys).size !== keys.length) return null;
  const order = form.get('sort_order');
  const highlight = form.get('highlight');
  if (typeof order !== 'string' || !/^\d{1,10}$/.test(order) ||
      (highlight !== null && highlight !== 'on')) return null;
  return parseDivisionInput({
    title: form.get('title'), description: form.get('description'), icon: form.get('icon'),
    status: form.get('status'), highlight: highlight === 'on', sort_order: Number(order),
  });
}

export type DivisionCard = PublicDivision & { icon: IconName };
export type AdminDivision = DivisionCard & { status: 'draft' | 'published'; version: string };
export const DIVISION_COLUMNS = 'id,title,description,icon,highlight,status,sort_order,updated_at';

function validId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9-]{0,119}$/.test(value);
}

export function projectAdminDivision(value: unknown): AdminDivision {
  if (!value || typeof value !== 'object') throw new Error('Invalid division');
  const row = value as Record<string, unknown>;
  const input = parseDivisionInput(Object.fromEntries(fields.map((key) => [key, row[key]])));
  if (!input || !validId(row.id) || typeof row.updated_at !== 'string' ||
      !Number.isFinite(Date.parse(row.updated_at))) throw new Error('Invalid division');
  return {
    id: row.id, title: input.title, description: input.description, icon: input.icon,
    highlight: input.highlight, sortOrder: input.sort_order, status: input.status, version: row.updated_at,
  };
}

export function projectPublishedDivisions(rows: unknown[]): DivisionCard[] {
  return rows.filter((row) => row && typeof row === 'object' &&
    (row as Record<string, unknown>).status === 'published').map((row) => {
    // Public queries intentionally do not select timestamps.
    const safe = projectAdminDivision({ ...row as object, updated_at: '2000-01-01T00:00:00Z' });
    return { id: safe.id, title: safe.title, description: safe.description,
      icon: safe.icon, highlight: safe.highlight, sortOrder: safe.sortOrder };
  }).sort((a, b) => a.sortOrder - b.sortOrder || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export interface DivisionResult { ok: boolean; message: string }
interface Mutation {
  operation: 'create' | 'update' | 'delete';
  input?: unknown;
  id?: string;
  version?: string;
}
interface Dependencies {
  client: SupabaseClient;
  authorize: () => Promise<unknown>;
  revalidate: (path: string) => void;
}

export async function mutateDivision(mutation: Mutation, deps: Dependencies): Promise<DivisionResult> {
  try { await deps.authorize(); } catch {
    return { ok: false, message: 'Akses ditolak. Silakan login sebagai admin.' };
  }
  const { operation, id, version } = mutation;
  if (!['create', 'update', 'delete'].includes(operation) ||
      (operation !== 'create' && (!validId(id) || typeof version !== 'string' ||
        version.length > 64 || !Number.isFinite(Date.parse(version))))) {
    return { ok: false, message: 'Permintaan tidak valid. Muat ulang halaman.' };
  }
  const input = operation === 'delete' ? null : parseDivisionInput(mutation.input);
  if (operation !== 'delete' && !input) {
    return { ok: false, message: 'Periksa judul, deskripsi, ikon, status dan urutan divisi.' };
  }
  try {
    const table = deps.client.from('divisions');
    const query = operation === 'create'
      ? table.insert({ ...input, id: `div-${crypto.randomUUID()}` })
      : (operation === 'update' ? table.update(input!) : table.delete())
        .eq('id', id!).eq('updated_at', version!);
    const { data, error } = await query.select('id').maybeSingle();
    if (error) return { ok: false, message: 'Perubahan gagal disimpan. Silakan coba lagi.' };
    if (!data) return { ok: false, message: 'Data sudah berubah atau dihapus. Muat ulang sebelum mencoba lagi.' };
  } catch {
    return { ok: false, message: 'Perubahan gagal disimpan. Silakan coba lagi.' };
  }
  try {
    deps.revalidate('/');
    deps.revalidate('/admin/divisi');
  } catch {
    return { ok: true, message: 'Perubahan tersimpan, tetapi penyegaran tampilan belum selesai. Muat ulang halaman.' };
  }
  return { ok: true, message: operation === 'delete' ? 'Divisi dihapus.' : 'Divisi tersimpan.' };
}
