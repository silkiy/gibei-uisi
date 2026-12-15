import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AssetValidationError,
  MAX_ASSET_SIZE_BYTES,
  assertOnlyFormDataKeys,
  generatedStoragePath,
  validateAssetContent,
  validateAssetKind,
  validateAssetMetadata,
} from '../../src/lib/admin/asset-validation.ts';

const PNG_SIGNATURE = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG_SIGNATURE = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const WEBP_SIGNATURE = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);
const PDF_SIGNATURE = new TextEncoder().encode('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n');
const PPT_SIGNATURE = Uint8Array.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...asciiUtf16Le('PowerPoint Document'),
]);
const DOC_SIGNATURE = Uint8Array.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...asciiUtf16Le('WordDocument'),
]);
const PPTX_SIGNATURE = Uint8Array.from([
  0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode('[Content_Types].xml ppt/presentation.xml'),
]);
const DOCX_SIGNATURE = Uint8Array.from([
  0x50, 0x4b, 0x03, 0x04, ...new TextEncoder().encode('[Content_Types].xml word/document.xml'),
]);

function asciiUtf16Le(value: string): number[] {
  return [...value].flatMap((char) => [char.charCodeAt(0), 0]);
}

function invalidContent(overrides: Partial<Parameters<typeof validateAssetContent>[0]> = {}) {
  return {
    kind: 'image' as const,
    originalName: 'photo.png',
    declaredMime: 'image/png',
    bytes: PNG_SIGNATURE,
    ...overrides,
  };
}

test('kind + required metadata + optional caption/title are validated server-side', () => {
  assert.equal(validateAssetKind('image'), 'image');
  assert.throws(() => validateAssetKind('svg'), AssetValidationError);
  assert.throws(() => validateAssetKind('review'), AssetValidationError);
  assert.deepEqual(validateAssetMetadata({ alt: '  Foto kegiatan  ', caption: '', title: '  Judul  ' }), {
    alt: 'Foto kegiatan',
    caption: null,
    title: 'Judul',
  });
  assert.throws(() => validateAssetMetadata({ alt: '' }), AssetValidationError);
  assert.throws(() => validateAssetMetadata({ alt: 'x'.repeat(501) }), AssetValidationError);
  assert.throws(() => validateAssetMetadata({ alt: 'x', caption: 'x'.repeat(1001) }), AssetValidationError);
  assert.throws(() => validateAssetMetadata({ alt: 'x', title: 'x'.repeat(256) }), AssetValidationError);
  assert.throws(() => validateAssetMetadata({ alt: 'x', extra: true }), AssetValidationError);
});

test('strict per-action form key allowlist rejects unknown + mass-assignment keys', () => {
  const formData = new FormData();
  formData.append('kind', 'image');
  formData.append('alt', 'Foto');
  assert.doesNotThrow(() => assertOnlyFormDataKeys(formData, ['kind', 'alt']));
  for (const key of ['id', 'storage_path', 'bucket', 'mime', 'size_bytes', 'owner_admin_id', 'is_admin', 'is_public', 'status', 'role', 'created_at', 'updated_at', 'unknown']) {
    const polluted = new FormData();
    polluted.append(key, 'x');
    assert.throws(() => assertOnlyFormDataKeys(polluted, ['kind', 'alt']), AssetValidationError, key);
  }
  const duplicated = new FormData();
  duplicated.append('alt', 'a');
  duplicated.append('alt', 'b');
  assert.throws(() => assertOnlyFormDataKeys(duplicated, ['alt']), AssetValidationError);
});

test('JPEG PNG WebP require matching signature + matching extension + matching server/client MIME', () => {
  assert.deepEqual(validateAssetContent(invalidContent()).mime, 'image/png');
  assert.equal(validateAssetContent(invalidContent()).extension, '.png');
  assert.deepEqual(
    validateAssetContent(invalidContent({ originalName: 'photo.jpeg', declaredMime: 'image/jpeg', bytes: JPEG_SIGNATURE })).mime,
    'image/jpeg',
  );
  assert.deepEqual(
    validateAssetContent(invalidContent({ originalName: 'photo.jpg', declaredMime: 'image/jpeg', bytes: JPEG_SIGNATURE })).mime,
    'image/jpeg',
  );
  assert.deepEqual(
    validateAssetContent(invalidContent({ originalName: 'photo.webp', declaredMime: 'image/webp', bytes: WEBP_SIGNATURE })).mime,
    'image/webp',
  );
  for (const patch of [
    { originalName: 'photo.jpg' },
    { originalName: 'photo.png.txt' },
    { originalName: 'photo.svg' },
    { originalName: 'photo.html' },
    { originalName: 'photo.exe' },
    { originalName: 'shell.php.png' },
    { originalName: 'x.svg.png' },
    { originalName: 'x.html.pdf' },
    { originalName: 'photo.png.' },
    { originalName: 'photo.png ' },
    { originalName: '../photo.png' },
    { originalName: '..\\photo.png' },
    { originalName: '/tmp/photo.png' },
    { originalName: 'https://evil.example/photo.png' },
    { originalName: 'photo.png\0.jpg' },
    { originalName: 'photo.png\n.jpg' },
    { originalName: 'CON.png' },
    { originalName: '.png' },
    { originalName: 'photo.' },
    { originalName: '' },
    { declaredMime: 'image/jpeg' },
    { declaredMime: 'text/html' },
    { declaredMime: 'image/svg+xml' },
    { declaredMime: 'image/png;base64,...' },
    { bytes: new TextEncoder().encode('<svg><script>alert(1)</script></svg>') },
    { bytes: new TextEncoder().encode('<!DOCTYPE html><script>alert(1)</script>') },
    { bytes: Uint8Array.from([0x4d, 0x5a, 0x90, 0x00]) },
    { bytes: new Uint8Array(0) },
  ]) {
    assert.throws(() => validateAssetContent(invalidContent(patch)), AssetValidationError, JSON.stringify(patch));
  }
});

test('PDF PPT PPTX DOC DOCX TXT map to allowed kinds only when content signature matches', () => {
  assert.deepEqual(validateAssetContent({
    kind: 'pdf', originalName: 'riset.pdf', declaredMime: 'application/pdf', bytes: PDF_SIGNATURE,
  }), { mime: 'application/pdf', extension: '.pdf', sizeBytes: PDF_SIGNATURE.byteLength });
  assert.deepEqual(validateAssetContent({
    kind: 'slide', originalName: 'slides.ppt', declaredMime: 'application/vnd.ms-powerpoint', bytes: PPT_SIGNATURE,
  }).mime, 'application/vnd.ms-powerpoint');
  assert.deepEqual(validateAssetContent({
    kind: 'slide', originalName: 'slides.pptx',
    declaredMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', bytes: PPTX_SIGNATURE,
  }).mime, 'application/vnd.openxmlformats-officedocument.presentationml.presentation');
  assert.deepEqual(validateAssetContent({
    kind: 'document', originalName: 'laporan.doc', declaredMime: 'application/msword', bytes: DOC_SIGNATURE,
  }).mime, 'application/msword');
  assert.deepEqual(validateAssetContent({
    kind: 'document', originalName: 'laporan.docx',
    declaredMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: DOCX_SIGNATURE,
  }).mime, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.deepEqual(validateAssetContent({
    kind: 'document', originalName: 'catatan.txt', declaredMime: 'text/plain', bytes: new TextEncoder().encode('Catatan aman\n'),
  }).mime, 'text/plain');
  assert.throws(() => validateAssetContent({
    kind: 'document', originalName: 'x.pptx', declaredMime: 'application/pdf', bytes: PDF_SIGNATURE,
  }), AssetValidationError);
  assert.throws(() => validateAssetContent({
    kind: 'document', originalName: 'x.pptx', declaredMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', bytes: PPTX_SIGNATURE,
  }), AssetValidationError);
});

test('SVG HTML XML executable disguised as allowed uploads are rejected', () => {
  const dangerous = [
    { originalName: 'x.svg', declaredMime: 'image/svg+xml', bytes: new TextEncoder().encode('<svg></svg>') },
    { originalName: 'x.png', declaredMime: 'image/png', bytes: new TextEncoder().encode('<svg></svg>') },
    { originalName: 'x.pdf', declaredMime: 'application/pdf', bytes: new TextEncoder().encode('<html>x</html>') },
    { originalName: 'x.pptx', declaredMime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', bytes: new TextEncoder().encode('<html></html>') },
    { originalName: 'x.docx', declaredMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: Uint8Array.from([0x4d, 0x5a, 0x90, 0x00]) },
    { originalName: 'x.docx.html', declaredMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: DOCX_SIGNATURE },
    { originalName: 'x.docx.exe', declaredMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: DOCX_SIGNATURE },
    { originalName: 'x.txt', declaredMime: 'text/plain', bytes: new TextEncoder().encode('<!DOCTYPE html><html><body>x</body></html>') },
    { originalName: 'x.txt', declaredMime: 'text/plain', bytes: new TextEncoder().encode('#!/bin/sh\necho no') },
    { originalName: 'x.txt', declaredMime: 'text/plain', bytes: new TextEncoder().encode('MZ') },
  ];
  for (const patch of dangerous) {
    assert.throws(() => validateAssetContent({ kind: 'document', ...patch }), AssetValidationError, JSON.stringify(patch));
  }
});

test('oversized + unsafe length + invalid kind rejected per kind; conservative limits', () => {
  assert.deepEqual(MAX_ASSET_SIZE_BYTES, {
    image: 5 * 1024 * 1024,
    pdf: 20 * 1024 * 1024,
    slide: 20 * 1024 * 1024,
    document: 20 * 1024 * 1024,
  });
  for (const kind of Object.keys(MAX_ASSET_SIZE_BYTES) as Array<keyof typeof MAX_ASSET_SIZE_BYTES>) {
    const max = MAX_ASSET_SIZE_BYTES[kind];
    const small = kind === 'image' ? PNG_SIGNATURE : PDF_SIGNATURE; // oversized check independent of signature validity
    const oversized = new Uint8Array(max + 1);
    oversized.set(small.slice(0, Math.min(small.length, oversized.length)));
    assert.throws(() => validateAssetContent({
      kind,
      originalName: kind === 'image' ? 'x.png' : kind === 'pdf' ? 'x.pdf' : kind === 'slide' ? 'x.ppt' : 'x.doc',
      declaredMime: '',
      bytes: oversized,
    }), AssetValidationError, kind);
  }
});

test('generatedStoragePath restricts generated extensions per kind + rejects active/executable + traversal + wrong-case', () => {
  const assetId = '00000000-0000-0000-0000-000000000123';
  const randomId = '00000000-0000-0000-0000-000000000999';
  const valid = [
    ['image', '.jpg'], ['image', '.png'], ['image', '.webp'],
    ['pdf', '.pdf'],
    ['slide', '.ppt'], ['slide', '.pptx'],
    ['document', '.doc'], ['document', '.docx'], ['document', '.txt'],
  ] as const;
  for (const [kind, extension] of valid) {
    assert.ok(generatedStoragePath(kind, assetId, extension, randomId).endsWith(extension));
  }
  const invalid = [
    '.exe', '.dll', '.js', '.mjs', '.cjs', '.php', '.svg', '.svgz', '.html', '.xhtml',
    '.docm', '.pptm', '.dotm', '.xml', '.jar', '.wasm', '.htm', '.shtml', '.sh', '.bat',
    '.PNG', '.png ', '.png\0', '../x', '.docx ', '.docx\0', '.docx.exe', '.docx.html',
  ];
  for (const extension of invalid) assert.throws(() => generatedStoragePath('image', assetId, extension, randomId), AssetValidationError, extension);
  for (const extension of ['.png', '.pdf', '.pptx', '.docx']) {
    const kind = extension === '.png' ? 'pdf' : extension === '.pdf' ? 'image' : extension === '.pptx' ? 'document' : 'slide';
    assert.throws(() => generatedStoragePath(kind, assetId, extension, randomId), AssetValidationError, `${kind} ${extension}`);
  }
});

test('generated ids + accepted UUID case are canonical lowercase', () => {
  const mixedCaseId = '00000000-0000-0000-0000-00000000012a';
  const randomId = '00000000-0000-0000-0000-000000000999';
  assert.ok(generatedStoragePath('image', mixedCaseId.toUpperCase(), '.png', randomId).includes(`/${mixedCaseId}/`));
});

test('macro-enabled + active Office inner extensions are rejected case-insensitively', () => {
  for (const name of ['x.xla.png', 'x.xlam.png', 'x.xls.png', 'x.xlsb.png', 'x.xlsm.png', 'x.xlt.png', 'x.xltm.png', 'x.xltx.png', 'x.xlm.png', 'x.ppsm.png', 'x.pptm.png', 'x.ppam.png']) {
    assert.throws(() => validateAssetContent(invalidContent({ originalName: name })), AssetValidationError, name);
  }
});

test('space-padded dangerous inner extensions are rejected case-insensitively', () => {
  const padding = [
    'x.exe .png', 'x.svg .png', 'x.html .png',
    'x.docx.php .png', 'x.docx. php.png', 'x.docx.php .png', 'x.docx.docm.png',
    'x.docx.pptm.png', 'x.docx.dotm.png', 'x.docx.docm .png', 'x.docx.pptm .png', 'x.docx.dotm .png',
    'x.docx.php\u200B.png', 'x.docx. php\u200C.png', 'x.docx.php\u200D .png',
    'x.docx. php.png',
  ];
  for (const name of padding) assert.throws(() => validateAssetContent(invalidContent({ originalName: name })), AssetValidationError, name);
  assert.doesNotThrow(() => validateAssetContent(invalidContent({ originalName: 'x.docx .png' })));
});

test('Unicode format characters cannot disguise any part of an uploaded filename', () => {
  for (const name of ['photo\u202E.png', 'x.ph\u2060p.png', 'x.php\u00AD.png', 'x\u061C.png', 'photo\u200B.png']) {
    assert.throws(() => validateAssetContent(invalidContent({ originalName: name })), AssetValidationError, name);
  }
});
