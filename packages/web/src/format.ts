import { formatMoney, parseMoney, type Minor } from '@budget/core';

export const money = (amount: Minor, currency = 'GBP') => formatMoney({ amount, currency });

export const whole = (amount: Minor) => money(amount).replace(/\.00$/, '');

export function parseMoneyInput(value: string): Minor | null {
  const cleaned = value.replaceAll(/[£€$\s]/g, '');
  if (cleaned === '') return 0;
  try {
    return parseMoney(cleaned);
  } catch {
    return null;
  }
}

export function formatDate(isoDate: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

export const dayMonth = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`));

export const monthLabel = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    ...(isoDate.slice(5, 7) === '01' && { year: 'numeric' }),
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`));

export const days = (count: number) => `${String(count)} ${count === 1 ? 'day' : 'days'}`;

export const dayOf = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );

export function amountType(amount: Minor): 'danger' | 'success' | 'secondary' {
  if (amount < 0) return 'danger';
  if (amount > 0) return 'success';
  return 'secondary';
}

const SUM = /^[+-]?\d*\.?\d+(?:[+\-*/]\d*\.?\d+)*$/;

export function evaluateMoneyInput(value: string, current: Minor): Minor | null {
  const cleaned = value.replaceAll(/[£€$\s,]/g, '');
  if (cleaned === '') return 0;
  if (!SUM.test(cleaned)) return null;
  const total = evaluateSum(cleaned);
  if (!Number.isFinite(total)) return null;
  const pence = Math.round(total * 100);
  return cleaned.startsWith('+') || cleaned.startsWith('-') ? current + pence : pence;
}

function evaluateSum(text: string): number {
  return text.split(/(?=[+-])|(?<=[+-])/).reduce<{ total: number; sign: number }>(
    (state, part) => {
      if (part === '+') return { ...state, sign: 1 };
      if (part === '-') return { ...state, sign: -1 };
      const product = part
        .split(/([*/])/)
        .reduce<{ value: number; op: string }>(
          (accumulator, piece) =>
            piece === '*' || piece === '/'
              ? { ...accumulator, op: piece }
              : { value: accumulator.op === '*' ? accumulator.value * Number(piece) : accumulator.value / Number(piece), op: '*' },
          { value: 1, op: '*' },
        ).value;
      return { total: state.total + state.sign * product, sign: 1 };
    },
    { total: 0, sign: 1 },
  ).total;
}

export const shortMonth = (month: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
