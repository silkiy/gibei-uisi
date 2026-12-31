import type { AssetKind } from './contracts';
import { ALLOWED_ASSET_MIME, isAssetKind } from './validation.ts';

export const MAX_ASSET_SIZE_BYTES: Record<AssetKind, number> = {
  image: 5 * 1024 * 1024,
  pdf: 20 * 1024 * 1024,
  slide: 20 * 1024 * 1024,
  document: 20 * 1024 * 1024,
};

export const ASSET_UPLOAD_ACCEPT: Record<AssetKind, string> = {
  image: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
  pdf: 'application/pdf,.pdf',
  slide:
    'application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation,.ppt,.pptx',
  document:
    'application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,.doc,.docx,.txt',
};

export const ASSET_UPLOAD_FORM_KEYS = ['file', 'kind', 'alt', 'caption', 'title'] as const;
export const ASSET_REPLACE_FORM_KEYS = ['file', 'alt', 'caption', 'title'] as const;

export class AssetValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssetValidationError';
  }
}

export interface ValidatedAssetContent {
  mime: string;
  extension: string;
  sizeBytes: number;
}

export interface ValidatedAssetMetadata {
  alt: string;
  caption: string | null;
  title: string | null;
}

const MIME_EXTENSIONS: Record<string, readonly string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
  'application/vnd.ms-powerpoint': ['.ppt'],
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': ['.pptx'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
  'text/plain': ['.txt'],
};

const GENERATED_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
  'application/vnd.ms-powerpoint': '.ppt',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': '.pptx',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': '.docx',
  'text/plain': '.txt',
};

const GENERATED_EXTENSIONS_BY_KIND: Record<AssetKind, readonly string[]> = {
  image: ['.jpg', '.png', '.webp'],
  pdf: ['.pdf'],
  slide: ['.ppt', '.pptx'],
  document: ['.doc', '.docx', '.txt'],
};

const DANGEROUS_EXTENSIONS = new Set([
  'app',
  'apk',
  'asp',
  'aspx',
  'bat',
  'cgi',
  'class',
  'cmd',
  'com',
  'cjs',
  'cpl',
  'csh',
  'dll',
  'docm',
  'dotm',
  'exe',
  'hta',
  'htm',
  'html',
  'inf',
  'jar',
  'js',
  'jse',
  'jsx',
  'ksh',
  'lnk',
  'mht',
  'mhtml',
  'mjs',
  'msi',
  'msp',
  'phtm',
  'php',
  'php3',
  'php4',
  'php5',
  'phar',
  'phtml',
  'pif',
  'pl',
  'ppam',
  'ppsm',
  'pptm',
  'potm',
  'ps1',
  'psd1',
  'psm1',
  'py',
  'rb',
  'reg',
  'scf',
  'sct',
  'scr',
  'sh',
  'shtml',
  'svg',
  'svgz',
  'sys',
  'ts',
  'tsx',
  'url',
  'vbe',
  'vbs',
  'wasm',
  'ws',
  'wsc',
  'wsf',
  'wsh',
  'xhtml',
  'xla',
  'xlam',
  'xll',
  'xlm',
  'xls',
  'xlsb',
  'xlsm',
  'xlsx',
  'xlt',
  'xltm',
  'xltx',
  'xml',
  'xsl',
  'xslt',
  'zsh',
]);

const WINDOWS_RESERVED_NAMES = new Set([
  'aux',
  'con',
  'nul',
  'prn',
  ...Array.from({ length: 9 }, (_, index) => `com${index + 1}`),
  ...Array.from({ length: 9 }, (_, index) => `lpt${index + 1}`),
]);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];
const RIFF_SIGNATURE = [0x52, 0x49, 0x46, 0x46];
const WEBP_SIGNATURE = [0x57, 0x45, 0x42, 0x50];
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d];
const OLE_CFBF_SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];

function startsWith(bytes: Uint8Array, signature: readonly number[], offset = 0): boolean {
  if (bytes.byteLength < offset + signature.length) return false;
  return signature.every((byte, index) => bytes[offset + index] === byte);
}

function byteSequenceIndex(bytes: Uint8Array, sequence: readonly number[]): number {
  if (sequence.length === 0 || bytes.byteLength < sequence.length) return -1;
  outer: for (let index = 0; index <= bytes.byteLength - sequence.length; index += 1) {
    for (let sequenceIndex = 0; sequenceIndex < sequence.length; sequenceIndex += 1) {
      if (bytes[index + sequenceIndex] !== sequence[sequenceIndex]) continue outer;
    }
    return index;
  }
  return -1;
}

function containsAscii(bytes: Uint8Array, value: string): boolean {
  return byteSequenceIndex(bytes, Array.from(new TextEncoder().encode(value))) !== -1;
}

function containsUtf16Le(bytes: Uint8Array, value: string): boolean {
  const encoded = [...value].flatMap((char) => [char.charCodeAt(0), 0]);
  return byteSequenceIndex(bytes, encoded) !== -1;
}

function originalExtension(name: string): string {
  const lastDot = name.lastIndexOf('.');
  return lastDot < 0 ? '' : name.slice(lastDot).toLowerCase();
}

export function validateOriginalName(value: unknown): string {
  if (typeof value !== 'string') throw new AssetValidationError('File name is required.');
  if (value.length === 0 || value.length > 255) throw new AssetValidationError('File name is invalid.');
  if (value.trim() !== value || value.trim().length === 0) throw new AssetValidationError('File name is invalid.');
  if (value.startsWith('.') || value.startsWith('~') || value.endsWith('.') || value.endsWith(' ')) {
    throw new AssetValidationError('File name is invalid.');
  }
  if (value.includes('..') || value.includes('/') || value.includes('\\') || value.includes(':')) {
    throw new AssetValidationError('Unsafe file name.');
  }
  if (value.includes('\0') || /[\u0000-\u001f\u007f<>|?*"']/.test(value) || /\p{Cf}/u.test(value)) {
    throw new AssetValidationError('Unsafe file name.');
  }
  if (value.includes('://') || value.toLowerCase().includes('javascript:')) throw new AssetValidationError('Unsafe file name.');
  const parts = value.split('.');
  for (const dangerousExtension of parts.slice(1)) {
    const normalizedExtension = dangerousExtension
      .replace(/[\u200b-\u200d\ufeff]/g, '')
      .trim()
      .replace(/\u00a0/g, '')
      .toLowerCase();
    if (DANGEROUS_EXTENSIONS.has(normalizedExtension)) throw new AssetValidationError('Unsafe file name.');
  }
  const baseName = (parts[0] ?? '').trim().replace(/\u00a0/g, '').toLowerCase();
  if (WINDOWS_RESERVED_NAMES.has(baseName)) throw new AssetValidationError('Unsafe file name.');
  return value;
}

function isSafePlainText(bytes: Uint8Array): boolean {
  if (bytes.byteLength === 0) return false;
  if (bytes.includes(0)) return false;
  if (startsWith(bytes, PNG_SIGNATURE) || startsWith(bytes, JPEG_SIGNATURE) || startsWith(bytes, OLE_CFBF_SIGNATURE)) return false;
  if (startsWith(bytes, ZIP_SIGNATURE) || startsWith(bytes, [0x4d, 0x5a])) return false;
  if (startsWith(bytes, PDF_SIGNATURE)) return false;
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return false;
  }
  const withoutBom = text.replace(/^\uFEFF/, '');
  const trimmed = withoutBom.trimStart();
  if (trimmed.startsWith('<')) return false;
  if (/<(?:!doctype\s+html|html|head|body|script|svg|iframe|object|embed|math|\?xml|\?php)\b/i.test(withoutBom)) return false;
  if (trimmed.startsWith('#!') || trimmed.toLowerCase().startsWith('mz')) return false;
  if (/^\s*(?:javascript|vbscript|data)\s*:/i.test(withoutBom)) return false;
  return true;
}

function detectMime(bytes: Uint8Array): string | null {
  if (startsWith(bytes, JPEG_SIGNATURE)) return 'image/jpeg';
  if (startsWith(bytes, PNG_SIGNATURE)) return 'image/png';
  if (startsWith(bytes, RIFF_SIGNATURE) && startsWith(bytes, WEBP_SIGNATURE, 8)) return 'image/webp';
  if (startsWith(bytes, PDF_SIGNATURE)) return 'application/pdf';
  if (startsWith(bytes, ZIP_SIGNATURE) && containsAscii(bytes, 'ppt/presentation.xml')) {
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  }
  if (startsWith(bytes, ZIP_SIGNATURE) && containsAscii(bytes, 'word/document.xml')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (startsWith(bytes, OLE_CFBF_SIGNATURE) && containsUtf16Le(bytes, 'PowerPoint Document')) return 'application/vnd.ms-powerpoint';
  if (startsWith(bytes, OLE_CFBF_SIGNATURE) && containsUtf16Le(bytes, 'WordDocument')) return 'application/msword';
  if (isSafePlainText(bytes)) return 'text/plain';
  return null;
}

export function validateAssetKind(value: unknown): AssetKind {
  if (!isAssetKind(value)) throw new AssetValidationError('Asset kind is invalid.');
  return value;
}

export function validateAssetMetadata(input: unknown): ValidatedAssetMetadata {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new AssetValidationError('Metadata is required.');
  const record = input as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!['alt', 'caption', 'title'].includes(key)) throw new AssetValidationError('Unknown metadata field.');
  }
  if (typeof record.alt !== 'string') throw new AssetValidationError('Alt text is required.');
  const alt = record.alt.trim();
  if (alt.length === 0 || alt.length > 500) throw new AssetValidationError('Alt text is invalid.');
  const caption = record.caption;
  const title = record.title;
  if (caption !== undefined && caption !== null && typeof caption !== 'string') throw new AssetValidationError('Caption is invalid.');
  if (title !== undefined && title !== null && typeof title !== 'string') throw new AssetValidationError('Title is invalid.');
  const validatedCaption = typeof caption === 'string' && caption.trim().length > 0 ? caption.trim() : null;
  const validatedTitle = typeof title === 'string' && title.trim().length > 0 ? title.trim() : null;
  if (validatedCaption !== null && validatedCaption.length > 1000) throw new AssetValidationError('Caption is invalid.');
  if (validatedTitle !== null && validatedTitle.length > 255) throw new AssetValidationError('Title is invalid.');
  return { alt, caption: validatedCaption, title: validatedTitle };
}

export function assertOnlyFormDataKeys(formData: FormData, allowedKeys: readonly string[]): void {
  const allowed = new Set(allowedKeys);
  const seen = new Set<string>();
  for (const key of formData.keys()) {
    if (!allowed.has(key)) throw new AssetValidationError('Unknown field.');
    if (seen.has(key)) throw new AssetValidationError('Duplicate field.');
    seen.add(key);
  }
}

export function validateAssetContent(input: {
  kind: AssetKind;
  originalName: string;
  declaredMime?: string | null;
  bytes: Uint8Array;
}): ValidatedAssetContent {
  const kind = validateAssetKind(input.kind);
  if (!(input.bytes instanceof Uint8Array)) throw new AssetValidationError('File content is invalid.');
  const sizeBytes = input.bytes.byteLength;
  if (sizeBytes === 0) throw new AssetValidationError('File is empty.');
  if (sizeBytes > MAX_ASSET_SIZE_BYTES[kind]) throw new AssetValidationError('File exceeds the size limit.');
  const originalName = validateOriginalName(input.originalName);
  const mime = detectMime(input.bytes);
  if (!mime || !(ALLOWED_ASSET_MIME[kind] as readonly string[]).includes(mime)) {
    throw new AssetValidationError('File type or content signature is not allowed.');
  }
  const extension = originalExtension(originalName);
  const allowedExtensions = MIME_EXTENSIONS[mime] ?? [];
  if (!extension || !allowedExtensions.includes(extension)) throw new AssetValidationError('File extension does not match content.');
  const declaredMime = typeof input.declaredMime === 'string' ? input.declaredMime.trim().toLowerCase() : '';
  if (declaredMime && declaredMime !== mime) throw new AssetValidationError('File MIME type does not match content.');
  return { mime, extension: GENERATED_EXTENSIONS[mime] ?? allowedExtensions[0] ?? '', sizeBytes };
}

/** Safe generated object name; original client name is validation-only + never used as a storage key. */
export function generatedStoragePath(kind: AssetKind, assetId: string, extension: string, randomId: string): string {
  if (!isAssetKind(kind)) throw new AssetValidationError('Asset kind is invalid.');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assetId)) {
    throw new AssetValidationError('Asset id is invalid.');
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(randomId)) {
    throw new AssetValidationError('Random id is invalid.');
  }
  if (!GENERATED_EXTENSIONS_BY_KIND[kind].includes(extension)) throw new AssetValidationError('Extension is invalid.');
  return `${kind}/${assetId.toLowerCase()}/${randomId}${extension}`;
}
