import { hasText } from '@budget/core';

const USUAL_SIZE = 16;
const USUAL_PHONE_SIZE = 17;
const LARGEST = 2;

function computeSizeOf(element: Element) {
  const { fontSize } = getComputedStyle(element);
  return hasText(fontSize) ? Number(fontSize.replace('px', '')) : USUAL_SIZE;
}

function findPhoneScale() {
  const probe = document.createElement('span');
  probe.style.font = '-apple-system-body';
  if (probe.style.font === '' || !matchMedia('(pointer: coarse)').matches) {
    return null;
  }
  document.body.append(probe);
  const scale = Math.min(computeSizeOf(probe) / USUAL_PHONE_SIZE, LARGEST);
  probe.remove();
  return scale;
}

export function followTextSize() {
  const scale = findPhoneScale();
  if (scale !== null) {
    document.documentElement.style.fontSize = `${String(scale * USUAL_SIZE)}px`;
  }
  return computeSizeOf(document.documentElement) / USUAL_SIZE;
}
