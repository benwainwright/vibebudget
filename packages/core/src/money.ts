import { PENCE_DIGITS, PENCE_PER_POUND } from './units.ts';

export type Minor = number;

const DECIMAL = /^([+-])?(\d+)(?:\.(\d{1,2})\d*$|$)/;

export function parseMoney(value: string): Minor {
  const match = DECIMAL.exec(value.trim().replaceAll(',', ''));
  if (!match) {
    throw new Error(`Invalid amount: "${value}"`);
  }
  const [, sign, whole, fraction = ''] = match;
  const minor = Number(whole) * PENCE_PER_POUND + Number(fraction.padEnd(PENCE_DIGITS, '0'));
  return sign === '-' && minor !== 0 ? -minor : minor;
}

interface FormatMoneyInput {
  amount: Minor;
  currency?: string;
  locale?: string;
}

export function formatMoney({ amount, currency = 'GBP', locale = 'en-GB' }: FormatMoneyInput): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount / PENCE_PER_POUND);
}

export function toDecimalString(amount: Minor): string {
  return (amount / PENCE_PER_POUND).toFixed(PENCE_DIGITS);
}

export function sum(values: Iterable<Minor>): Minor {
  let total: Minor = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}
