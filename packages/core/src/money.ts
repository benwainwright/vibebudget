/**
 * All money in the app is stored as an integer number of minor units
 * (pence, cents...). Positive amounts are inflows, negative are outflows.
 */
export type Minor = number;

const DECIMAL = /^([+-])?(\d+)(?:\.(\d{1,2})\d*)?$/;

/**
 * Converts a decimal string such as "-12.3" or "1500" (as returned by the
 * GoCardless API, or typed by a user) into minor units. Extra precision beyond
 * two decimal places is truncated.
 */
export function parseMoney(value: string): Minor {
  const match = DECIMAL.exec(value.trim().replace(/,/g, ''));
  if (!match) {
    throw new Error(`Invalid amount: "${value}"`);
  }
  const [, sign, whole, fraction = ''] = match;
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return sign === '-' && minor !== 0 ? -minor : minor;
}

/** Formats minor units as a localised currency string, e.g. "£12.30". */
export function formatMoney(amount: Minor, currency = 'GBP', locale = 'en-GB'): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount / 100);
}

/** Formats minor units as a plain decimal string, e.g. "-12.30". */
export function toDecimalString(amount: Minor): string {
  return (amount / 100).toFixed(2);
}

export function sum(values: readonly Minor[]): Minor {
  return values.reduce((total, value) => total + value, 0);
}
