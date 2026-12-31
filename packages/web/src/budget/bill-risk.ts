import { requirePresent } from '@budget/core';
import type { Minor, BillsDue } from '@budget/core';

export function findBillsLeft(left: Minor, due: BillsDue | undefined) {
  if (!due) {
    return null;
  }
  const short = due.needed - Math.max(left, 0);
  let paid = Math.max(left, 0);
  const atRisk = due.payments.find((payment) => (paid -= -requirePresent(payment.amount)) < 0);
  return { needed: due.needed, spare: left - due.needed, short, atRisk };
}

export function findBillRisk({ available, taking, due }: { available: Minor; taking: Minor; due: BillsDue | undefined }) {
  const risk = findBillsLeft(available - Math.min(taking, available), due);
  return risk && { ...risk, spare: available - risk.needed };
}
