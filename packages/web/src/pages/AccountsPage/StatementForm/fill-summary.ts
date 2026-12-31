import type { StatementFill } from '@budget/core';
import { formatCount } from '#src/lib/counted.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';

export function fillSummary(fill: StatementFill, currency: string): string[] {
  const added = `Added ${formatCount(fill.added, 'transaction')} the app didn’t have, coming to ${formatMoneyAmount(fill.addedTotal, currency)}.`;
  const change = formatMoneyAmount(fill.startingBalanceChange, currency);
  const movesAdded = formatCount(fill.potMovesAdded, 'earlier move');
  const lines = [
    { isTold: true, text: fill.added === 0 ? 'Nothing was missing.' : added },
    {
      isTold: fill.startingBalanceChange !== 0,
      text: `Changed the starting balance by ${change}, so the balance still matches the bank’s.`,
    },
    { isTold: true, text: `The balance is now ${formatMoneyAmount(fill.balance, currency)}.` },
    { isTold: fill.potMovesAdded > 0, text: `Added ${movesAdded} to and from pots, as transfers to a closed account of their own.` },
    { isTold: fill.deleted > 0, text: `Left out ${String(fill.deleted)} you’d deleted.` },
    { isTold: fill.potMoves > 0, text: `Left out ${formatCount(fill.potMoves, 'move')} to and from pots from before the app kept them.` },
  ];
  return lines.filter(({ isTold }) => isTold).map(({ text }) => text);
}
