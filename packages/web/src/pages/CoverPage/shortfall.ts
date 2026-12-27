import type { BudgetCategoryLine, Dashboard, Minor } from '@budget/core';
import { money } from '#src/lib/format.ts';

export interface Shortfall {
  readonly over: Minor;
  readonly bills: Minor;
  readonly short: Minor;
}

export function shortfall(line: BudgetCategoryLine, known: Dashboard | undefined): Shortfall {
  const bills = known?.billsAtRisk.find((risk) => risk.categoryId === line.id)?.needed ?? 0;
  const over = Math.max(-line.available, 0);
  return { over, bills, short: Math.max(over, bills - Math.max(line.available, 0)) };
}

export function shortfallText(
  { name, available }: BudgetCategoryLine,
  { over, bills, short }: Shortfall,
): string {
  if (over === 0) {
    return `${name} has ${money(available)} for ${money(bills)} of bills still to pay, ${money(short)} short.`;
  }
  if (bills === 0) {
    return `${name} has spent ${money(over)} more than it had.`;
  }
  return `${name} is ${money(over)} overspent, and ${money(short)} short with its bills still to pay.`;
}
