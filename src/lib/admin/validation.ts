import type { AssetKind, PublishStatus } from './contracts';

const HTTPS = /^https:\/\/[^\s]+$/i; // hanya https untuk tautan keluar
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Tautan keluar: hanya https. */
export function isSafeHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && HTTPS.test(value.trim()) && !value.includes('\n');
}

export function isValidDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE_ONLY.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function isPublishStatus(value: unknown): value is PublishStatus {
  return value === 'draft' || value === 'published';
}

export function isAssetKind(value: unknown): value is AssetKind {
  return value === 'image' || value === 'pdf' || value === 'slide' || value === 'document';
}

/**
 * Denylist global; tetap perlu per-action allowlist.
 * `role` + `status` tidak selalu dilarang (mis. `members.role`, `status` admin-set),
 * tetapi tidak boleh lolos di action yang tidak memang mengizinkannya.
 */
export const FORBIDDEN_INPUT_KEYS = [
  'id',
  'status',
  'published',
  'isAdmin',
  'is_admin',
  'isActive',
  'is_active',
  'role',
  'ownerId',
  'ownerAdminId',
  'owner_admin_id',
  'userId',
  'user_id',
  'createdAt',
  'created_at',
  'updatedAt',
  'updated_at',
  'sectionTitle',
  'section_title',
] as const;

/** Nama penyimpanan aman: tanpa traversal/absolut/URL. */
export function isSafeStoragePath(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value.includes('..') || value.startsWith('/') || value.includes('\\')) return false;
  if (/^[a-zA-Z]+:\/\//.test(value)) return false;
  return /^[a-zA-Z0-9._/-]+$/.test(value) && value.length <= 512;
}

/** Batas upload konservatif. Tidak terima SVG/HTML/executable. */
export const ALLOWED_ASSET_MIME: Record<AssetKind, readonly string[]> = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  pdf: ['application/pdf'],
  slide: ['application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  document: [
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'text/plain',
  ],
};

export function isAllowedAssetMime(kind: AssetKind, mime: unknown): boolean {
  return typeof mime === 'string' && ALLOWED_ASSET_MIME[kind].includes(mime.toLowerCase());
}
