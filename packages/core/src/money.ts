import { PENCE_DIGITS, PENCE_PER_POUND } from './units.ts';

export type Minor = number;

const DECIMAL = /^([+-])?(\d+)(?:\.(\d{1,2})\d*)?$/;

export function parseMoney(value: string): Minor {
  const match = DECIMAL.exec(value.trim().replace(/,/g, ''));
  if (!match) {
    throw new Error(`Invalid amount: "${value}"`);
  }
  const [, sign, whole, fraction = ''] = match;
  const minor = Number(whole) * PENCE_PER_POUND + Number(fraction.padEnd(PENCE_DIGITS, '0'));
  return sign === '-' && minor !== 0 ? -minor : minor;
}

export function formatMoney(amount: Minor, currency = 'GBP', locale = 'en-GB'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount / PENCE_PER_POUND);
}

export function toDecimalString(amount: Minor): string {
  return (amount / PENCE_PER_POUND).toFixed(PENCE_DIGITS);
}

export function sum(values: readonly Minor[]): Minor {
  return values.reduce((total, value) => total + value, 0);
}
