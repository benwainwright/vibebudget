import { formatMoney, parseMoney, type Minor } from '@budget/core';

export const money = (amount: Minor, currency = 'GBP') => formatMoney(amount, currency);

/** An amount without its pence when it has none, as on an axis: "£1,500". */
export const whole = (amount: Minor) => money(amount).replace(/\.00$/, '');

/** Parses what someone typed into a money field. Returns null if it isn't a number. */
export function parseMoneyInput(value: string): Minor | null {
  const cleaned = value.replace(/[£€$\s]/g, '');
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

/** A day as "17 Dec". */
export const dayMonth = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${isoDate}T00:00:00Z`));

/** A day's month along a chart: "Feb", with the year on January ("Jan 2027"). */
export const monthLabel = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    ...(isoDate.slice(5, 7) === '01' ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(`${isoDate}T00:00:00Z`));

/** "1 day", "12 days". */
export const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`;

/** "Fri 4 Dec": a day in a month that's already plain. */
export const dayOf = (isoDate: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );

/** How an amount is shown: red when negative, green when positive. */
export function amountType(amount: Minor): 'danger' | 'success' | 'secondary' {
  if (amount < 0) return 'danger';
  if (amount > 0) return 'success';
  return 'secondary';
}

const SUM = /^\d*\.?\d+(?:[+\-*/]\d*\.?\d+)*$/;

/**
 * Works out what someone typed into an amount they're changing. A plain
 * number replaces it. A leading + or - changes it by that much ("+50" adds
 * £50), and simple sums such as "120+35.50" or "40*3" are worked out.
 * Returns null if it isn't one of those.
 */
export function evaluateMoneyInput(value: string, current: Minor): Minor | null {
  const cleaned = value.replace(/[£€$\s,]/g, '');
  if (cleaned === '') return 0;
  const relative = cleaned.startsWith('+') || cleaned.startsWith('-');
  const sumText = relative ? `${cleaned.slice(1)}` : cleaned;
  if (!SUM.test(sumText)) return null;
  const total = evaluateSum(sumText);
  if (!Number.isFinite(total)) return null;
  const pence = Math.round(total * 100);
  if (!relative) return pence;
  return cleaned.startsWith('+') ? current + pence : current - pence;
}

/** Adds up a sum of plain numbers with + - * /, multiplying and dividing first. */
function evaluateSum(text: string): number {
  return text.split(/(?=[+-])|(?<=[+-])/).reduce<{ total: number; sign: number }>(
    (state, part) => {
      if (part === '+') return { ...state, sign: 1 };
      if (part === '-') return { ...state, sign: -1 };
      const product = part
        .split(/([*/])/)
        .reduce<{ value: number; op: string }>(
          (acc, piece) =>
            piece === '*' || piece === '/'
              ? { ...acc, op: piece }
              : { value: acc.op === '*' ? acc.value * Number(piece) : acc.value / Number(piece), op: '*' },
          { value: 1, op: '*' },
        ).value;
      return { total: state.total + state.sign * product, sign: 1 };
    },
    { total: 0, sign: 1 },
  ).total;
}

/** "Dec 26": short enough for a column a month. */
export const shortMonth = (month: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(`${month}-01T00:00:00Z`));
