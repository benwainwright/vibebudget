import { requirePresent } from '#src/lookup.ts';
import { toDecimalString, type Minor } from '#src/money.ts';
import { quoteValue } from './complete.ts';

export function listAmountClauses({ outflow, min, max }: { outflow: boolean | null; min: Minor | null; max: Minor | null }): string[] {
  const parts = outflow === null ? [] : [`direction = ${outflow ? 'out' : 'in'}`];
  if (min !== null && min === max) {
    return [...parts, `amount = ${toDecimalString(min)}`];
  }
  if (min !== null) {
    parts.push(`amount >= ${toDecimalString(min)}`);
  }
  if (max !== null) {
    parts.push(`amount <= ${toDecimalString(max)}`);
  }
  return parts;
}

const SIMILAR_SHARE = 0.1;

export function getSimilarPayments(payee: string, amounts: readonly Minor[]): string {
  const sizes = amounts.map((amount) => Math.abs(amount));
  const clauses = payee.trim() === '' ? [] : [`payee ~~ ${quoteValue(payee.trim())}`];
  const min = Math.floor(Math.min(...sizes) * (1 - SIMILAR_SHARE));
  const max = Math.ceil(Math.max(...sizes) * (1 + SIMILAR_SHARE));
  return [...clauses, ...listAmountClauses({ outflow: requirePresent(amounts[0]) < 0, min, max })].join(' and ');
}
