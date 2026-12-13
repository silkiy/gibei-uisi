import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveActiveSectionId,
  type SectionPosition,
} from '../../src/components/site/active-section.ts';

const sections: SectionPosition[] = [
  { id: 'beranda', top: -200 },
  { id: 'tentang', top: 300 },
  { id: 'divisi', top: 900 },
];

test('resolveActiveSectionId uses the last section above the activation line', () => {
  assert.equal(resolveActiveSectionId(sections, 400, 'beranda', false), 'tentang');
});

test('resolveActiveSectionId keeps the initial section before any section crosses the line', () => {
  assert.equal(resolveActiveSectionId(sections, -100, 'beranda', false), 'beranda');
});

test('resolveActiveSectionId switches to the last section at page bottom', () => {
  assert.equal(resolveActiveSectionId(sections, 400, 'beranda', true), 'divisi');
});

test('resolveActiveSectionId falls back when there are no sections', () => {
  assert.equal(resolveActiveSectionId([], 0, 'beranda', false), 'beranda');
});

test('resolveActiveSectionId keeps the initial section when the page is empty and at the bottom', () => {
  assert.equal(resolveActiveSectionId([], 0, 'beranda', true), 'beranda');
});
