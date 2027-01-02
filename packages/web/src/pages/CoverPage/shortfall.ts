import type { BudgetCategoryLine, Dashboard, Minor } from '@budget/core';
import { formatMoneyAmount } from '#src/lib/format.ts';

export interface Shortfall {
  readonly over: Minor;
  readonly bills: Minor;
  readonly short: Minor;
}

export function buildShortfall(line: BudgetCategoryLine, known: Dashboard | undefined): Shortfall {
  const bills = known?.billsAtRisk.find((risk) => risk.categoryId === line.id)?.needed ?? 0;
  const likely = known?.paces?.find((pace) => pace.categoryId === line.id)?.short ?? 0;
  const over = Math.max(-line.available, 0);
  return { over, bills, short: Math.max(over, bills - Math.max(line.available, 0), likely) };
}

export function describeShortfallText({ name, available }: BudgetCategoryLine, { over, bills, short }: Shortfall): string {
  if (over === 0 && bills === 0) {
    return `${name} has ${formatMoneyAmount(available)}, and is likely to need about ${formatMoneyAmount(short)} more this month.`;
  }
  if (over === 0) {
    return `${name} has ${formatMoneyAmount(available)} for ${formatMoneyAmount(bills)} of bills still to pay, ${formatMoneyAmount(short)} short.`;
  }
  if (bills === 0) {
    return `${name} has spent ${formatMoneyAmount(over)} more than it had.`;
  }
  return `${name} is ${formatMoneyAmount(over)} overspent, and ${formatMoneyAmount(short)} short with its bills still to pay.`;
}
