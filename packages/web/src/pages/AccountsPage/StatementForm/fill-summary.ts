import type { StatementFill } from '@budget/core';
import { money } from '../../../lib/format.ts';

export function fillSummary(fill: StatementFill, currency: string): string[] {
  return [
    fill.added === 0
      ? 'Nothing was missing.'
      : `Added ${String(fill.added)} transaction${fill.added === 1 ? '' : 's'} the app didn’t have, coming to ${money(fill.addedTotal, currency)}.`,
    ...(fill.startingBalanceChange === 0
      ? []
      : [`Changed the starting balance by ${money(fill.startingBalanceChange, currency)}, so the balance still matches the bank’s.`]),
    `The balance is now ${money(fill.balance, currency)}.`,
    ...(fill.potMovesAdded > 0
      ? [
          `Added ${String(fill.potMovesAdded)} earlier move${fill.potMovesAdded === 1 ? '' : 's'} to and from pots, as transfers to a closed account of their own.`,
        ]
      : []),
    ...(fill.deleted > 0 ? [`Left out ${String(fill.deleted)} you’d deleted.`] : []),
    ...(fill.potMoves > 0
      ? [`Left out ${String(fill.potMoves)} move${fill.potMoves === 1 ? '' : 's'} to and from pots from before the app kept them.`]
      : []),
  ];
}
