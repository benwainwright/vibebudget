import { describe, expect, it } from 'vitest';
import type { Account } from '#src/index.ts';
import { onHand } from '#src/forecast/on-hand.ts';

const account = (id: string, fields: Partial<Account>): Account =>
  ({
    id,
    name: id,
    type: 'current',
    onBudget: true,
    closed: false,
    balance: 0,
    ...fields,
  }) as Account;

describe('onHand', () => {
  it('adds up the open accounts that are on the budget', () => {
    expect(
      onHand([
        account('current', { balance: 1000 }),
        account('cash', { balance: 200 }),
        account('pension', { balance: 5000, onBudget: false }),
        account('old', { balance: 70, closed: true }),
      ]),
    ).toBe(1200);
  });
});
