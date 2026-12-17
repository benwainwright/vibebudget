import type { Minor } from '../money.ts';
import { quoteValue } from './complete.ts';

const pounds = (minor: Minor) => (minor / 100).toFixed(2);

/** The amount clauses for money going one way, between two sizes. */
export function amountClauses(outflow: boolean | null, min: Minor | null, max: Minor | null): string[] {
  const parts = outflow === null ? [] : [`direction = ${outflow ? 'out' : 'in'}`];
  if (min !== null && min === max) return [...parts, `amount = ${pounds(min)}`];
  if (min !== null) parts.push(`amount >= ${pounds(min)}`);
  if (max !== null) parts.push(`amount <= ${pounds(max)}`);
  return parts;
}

/**
 * A query for payments like some already seen: to the payee, roughly, and
 * going the same way for between 10% under the smallest and 10% over the largest.
 */
export function similarPayments(payee: string, amounts: readonly Minor[]): string {
  const sizes = amounts.map(Math.abs);
  const clauses = payee.trim() === '' ? [] : [`payee ~~ ${quoteValue(payee.trim())}`];
  const min = Math.floor(Math.min(...sizes) * 0.9);
  const max = Math.ceil(Math.max(...sizes) * 1.1);
  return [...clauses, ...amountClauses((amounts[0] as Minor) < 0, min, max)].join(' and ');
}
