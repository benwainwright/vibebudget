import { parseMoney, PENCE_PER_POUND, type Minor } from '@budget/core';

export function parseMoneyInput(value: string): Minor | null {
  const cleaned = value.replaceAll(/[£€$\s]/g, '');
  if (cleaned === '') {
    return 0;
  }
  try {
    return parseMoney(cleaned);
  } catch {
    return null;
  }
}

const NUMBER = /^(?:\d+|\d*\.\d+)$/;
const SIGN = /^[+-]/;

const isSum = (text: string) =>
  text
    .replace(SIGN, '')
    .split(/[+\-*/]/)
    .every((part) => NUMBER.test(part));

export function evaluateMoneyInput(value: string, current: Minor): Minor | null {
  const cleaned = value.replaceAll(/[£€$\s,]/g, '');
  if (cleaned === '') {
    return 0;
  }
  if (!isSum(cleaned)) {
    return null;
  }
  const total = evaluateSum(cleaned);
  if (!Number.isFinite(total)) {
    return null;
  }
  const pence = Math.round(total * PENCE_PER_POUND);
  return SIGN.test(cleaned) ? current + pence : pence;
}

function evaluateSum(text: string): number {
  let total = 0;
  for (const term of text.split(/(?=[+-])/)) {
    const size = evaluateProduct(term.replace(SIGN, ''));
    total += term.startsWith('-') ? -size : size;
  }
  return total;
}

function evaluateProduct(text: string): number {
  let product = 1;
  const factors = `*${text}`.split(/(?=[*/])/);
  for (const factor of factors) {
    const size = Number(factor.slice(1));
    product = factor.startsWith('*') ? product * size : product / size;
  }
  return product;
}
