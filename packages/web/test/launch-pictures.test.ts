import { readFileSync } from 'node:fs';
import path from 'node:path';
import { requirePresent } from '@budget/core';
import { expect, it } from 'bun:test';

const WEB = path.resolve(import.meta.dirname, '..');
const WIDTH_AT = 16;
const HEIGHT_AT = 20;

const page = new DOMParser().parseFromString(readFileSync(path.join(WEB, 'index.html'), 'utf8'), 'text/html');
const pictures = Array.from(page.querySelectorAll<HTMLLinkElement>('link[rel="apple-touch-startup-image"]'), (link) => ({
  media: link.media,
  file: requirePresent(link.getAttribute('href')),
}));

const numbersIn = (media: string) => Array.from(media.matchAll(/\d+/g), ([digits]) => Number(digits));

it('has launch pictures', () => {
  expect(pictures).not.toHaveLength(0);
});

it.each(pictures)('fills the iPhone screen that $file is for', ({ media, file }) => {
  const picture = readFileSync(path.join(WEB, 'public', file));
  const [width = 0, height = 0, ratio = 0] = numbersIn(media);
  expect(picture.readUInt32BE(WIDTH_AT)).toBe(width * ratio);
  expect(picture.readUInt32BE(HEIGHT_AT)).toBe(height * ratio);
});
