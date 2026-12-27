import { hasText } from '@budget/core';
import type { Outcome } from '#src/auto-budget/types.ts';
import { Typography } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { money } from '#src/lib/format.ts';

interface PotMovesProperties {
  readonly pots: NonNullable<Outcome['pots']>;
}

export function PotMoves({ pots }: PotMovesProperties) {
  return (
    <section aria-label="Pots">
      <Typography.Title level={3} style={{ fontSize: '0.9375rem' }}>
        Then it moved money between pots
      </Typography.Title>
      {hasText(pots.error) && (
        <Notice type="warning" title={`Couldn’t move money between pots: ${pots.error}`} />
      )}
      {!hasText(pots.error) && pots.moves.length === 0 && (
        <Muted small>The pots already held the right amounts.</Muted>
      )}
      {pots.moves.map((move, index) => {
        const what = `${money(Math.abs(move.amount))} ${move.amount > 0 ? 'into' : 'out of'} ${move.name}`;
        return (
          <div key={index}>
            {hasText(move.error) ? `Couldn’t move ${what}: ${move.error}` : what}
          </div>
        );
      })}
    </section>
  );
}
