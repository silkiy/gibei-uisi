import { isValidDateOnly } from './validation.ts';

export type ContentSection = 'pengurus' | 'riset' | 'dokumentasi';
export type ContentInput = Record<string, string | number | null>;
export const CONTENT_TABLES = { pengurus: 'members', riset: 'research', dokumentasi: 'documentation' } as const;
export const CONTENT_FIELDS = {
  pengurus: ['name', 'role', 'photo_asset_id', 'status', 'sort_order'],
  riset: ['category', 'date', 'title', 'description', 'author', 'action_label', 'link_url', 'file_asset_id', 'cover_asset_id', 'status', 'sort_order', 'article_body'],
  dokumentasi: ['image_asset_id', 'image_path', 'alt', 'caption', 'status', 'sort_order'],
} as const;
export const LEGACY_DOCUMENTATION_IMAGES = ['/images/hero-community-v3.png', '/images/hero-learning-v2.png'] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isContentSection = (value: unknown): value is ContentSection =>
  value === 'pengurus' || value === 'riset' || value === 'dokumentasi';
export const isContentId = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9-]{0,119}$/.test(value);
export const isPlainText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max &&
  !/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);

/** Plain article text is escaped at render time, not interpreted as markup. */
export function parseArticleBody(value: unknown): string | null | false {
  if (value === undefined || value === null) return null; // legacy records/forms
  if (typeof value !== 'string' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value)) return false;
  const text = value.replace(/\r\n?/g, '\n'); // browser multipart normalizes newlines to CRLF
  if (text.length > 100000 || Array.from(text).length > 50000) return false;
  return text.trim() ? text : null;
}

export function safeHttpsUrl(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 2048 || !/^https:\/\//i.test(value) ||
      /[\s\\<>\u0000-\u001f\u007f]|%(?:0[0-9a-f]|1[0-9a-f]|7f)/i.test(value)) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function parseContentInput(section: ContentSection, value: unknown): ContentInput | null {
  if (!isContentSection(section) || !value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const fields: readonly string[] = CONTENT_FIELDS[section];
  if (Object.keys(row).some((key) => !fields.includes(key)) ||
      (row.status !== 'draft' && row.status !== 'published') ||
      typeof row.sort_order !== 'number' || !Number.isInteger(row.sort_order) ||
      row.sort_order < 0 || row.sort_order > 2147483647) return null;
  const result: ContentInput = { status: row.status, sort_order: row.sort_order };
  const textLimits = section === 'pengurus' ? { name: 255, role: 255 } :
    section === 'riset' ? { category: 120, title: 500, description: 4000, author: 255, action_label: 120 } :
      { alt: 500 };
  for (const [key, limit] of Object.entries(textLimits)) {
    if (!isPlainText(row[key], limit)) return null;
    result[key] = (row[key] as string).trim();
  }
  const assetFields = section === 'pengurus' ? ['photo_asset_id'] :
    section === 'riset' ? ['file_asset_id', 'cover_asset_id'] : ['image_asset_id'];
  for (const key of assetFields) {
    const id = row[key];
    if (id !== null && id !== '' && (typeof id !== 'string' || !UUID.test(id))) return null;
    result[key] = typeof id === 'string' && id !== '' ? id.toLowerCase() : null;
  }
  if (section === 'riset') {
    const body = parseArticleBody(row.article_body);
    if (body === false) return null;
    result.article_body = body;
    if (!isValidDateOnly(row.date)) return null;
    result.date = row.date;
    const link = row.link_url;
    if (link !== null && link !== '' && typeof link !== 'string') return null;
    result.link_url = link === null || link === '' ? null : safeHttpsUrl(link);
    if ((link !== null && link !== '' && !result.link_url) || (result.link_url && result.file_asset_id)) return null;
  }
  if (section === 'dokumentasi') {
    const path = row.image_path;
    if (path !== null && path !== '' && !LEGACY_DOCUMENTATION_IMAGES.some((image) => image === path)) return null;
    result.image_path = typeof path === 'string' && path !== '' ? path : null;
    if ((!result.image_asset_id && !result.image_path) || (result.image_asset_id && result.image_path)) return null;
    if (row.caption !== null && row.caption !== '' && !isPlainText(row.caption, 1000)) return null;
    result.caption = typeof row.caption === 'string' && row.caption.trim() ? row.caption.trim() : null;
  }
  return result;
}

export function contentInputFromForm(section: ContentSection, form: FormData): ContentInput | null {
  if (!isContentSection(section)) return null;
  const keys = [...form.keys()];
  if (new Set(keys).size !== keys.length || keys.some((key) => !(CONTENT_FIELDS[section] as readonly string[]).includes(key))) return null;
  const order = form.get('sort_order');
  if (typeof order !== 'string' || !/^\d{1,10}$/.test(order)) return null;
  const values = Object.fromEntries(form);
  return parseContentInput(section, { ...values, sort_order: Number(order) });
}
