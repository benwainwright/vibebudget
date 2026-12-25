import type { Outcome } from '../../../auto-budget/types.ts';
import { Typography, Alert } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { money } from '../../../lib/format.ts';

interface PotMovesProperties {
  readonly pots: NonNullable<Outcome['pots']>;
}

export function PotMoves({ pots }: PotMovesProperties) {
  return (
    <section aria-label="Pots">
      <Typography.Title level={4} style={{ fontSize: 15 }}>
        Then it moved money between pots
      </Typography.Title>
      {pots.error && <Alert type="warning" title={`Couldn’t move money between pots: ${pots.error}`} />}
      {!pots.error && pots.moves.length === 0 && <Muted small>The pots already held the right amounts.</Muted>}
      {pots.moves.map((move, index) => {
        const what = `${money(Math.abs(move.amount))} ${move.amount > 0 ? 'into' : 'out of'} ${move.name}`;
        return <div key={index}>{move.error ? `Couldn’t move ${what}: ${move.error}` : what}</div>;
      })}
    </section>
  );
}
