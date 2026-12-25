import type { PotTransferRecord } from '../repository/shared.ts';
import { describe, it, expect } from 'vitest';
import type { PotPlan } from '@budget/core';
import { potMoves } from './run-record.ts';

const made = ({ potId, amount, error = null }: { potId: string; amount: number; error?: string | null }) =>
  ({ potId, amount, error, status: error ? 'failed' : 'done' }) as PotTransferRecord;

describe('the pots auto budget moved money between', () => {
  const plan = { pots: [{ potId: 'pot-1', name: 'Bills' }] } as unknown as PotPlan;

  it('names each move, and says when none could be made', () => {
    expect(potMoves({ live: false, plan, made: [] })).toBeNull();
    expect(potMoves({ error: 'Monzo is down' })).toEqual({ moves: [], error: 'Monzo is down' });
    expect(potMoves({ live: true, busy: true, plan: null, made: [] })).toEqual({
      moves: [],
      error: 'Another pot sync was still moving money',
    });
    expect(
      potMoves({
        live: true,
        plan,
        made: [made({ potId: 'pot-1', amount: 500 }), made({ potId: 'pot-2', amount: -200, error: 'Refused' })],
      }),
    ).toEqual({
      moves: [
        { name: 'Bills', amount: 500, error: null },
        { name: 'A pot', amount: -200, error: 'Refused' },
      ],
      error: null,
    });
    expect(potMoves({ live: true, plan: null, made: [made({ potId: 'pot-1', amount: 100 })] })?.moves[0]?.name).toBe('A pot');
  });
});
