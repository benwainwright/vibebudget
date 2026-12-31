import { hasText } from '@budget/core';
import type { Outcome } from '#src/auto-budget/types.ts';
import { Notice } from '#src/components/core/Notice.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { AmountsTable, type AmountRow } from '#src/components/features/history/AmountsTable/AmountsTable.tsx';

type Pots = NonNullable<Outcome['pots']>;

interface PotMovesProperties {
  readonly pots: Pots;
}

function buildPotRow({ name, amount, error }: Pots['moves'][number]): AmountRow {
  const way = amount > 0 ? 'into' : 'out of';
  return {
    name,
    amount: Math.abs(amount),
    detail: hasText(error) ? `Couldn’t move ${way} the pot: ${error}` : `Moved ${way} the pot`,
  };
}

export function PotMoves({ pots }: PotMovesProperties) {
  if (hasText(pots.error)) {
    return <Notice type="warning" title={`Couldn’t move money between pots: ${pots.error}`} />;
  }
  if (pots.moves.length === 0) {
    return <Muted small>The pots already held the right amounts.</Muted>;
  }
  return (
    <AmountsTable
      title="Moved between pots"
      columns={['Pot', 'What happened', 'Amount']}
      rows={pots.moves.map((move) => buildPotRow(move))}
    />
  );
}
