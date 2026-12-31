import { describe, expect, it } from 'bun:test';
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
  it('adds up the open accounts that are on the budget, but not cash, which can’t pay bills by card', () => {
    expect(
      onHand([
        account('current', { balance: 1000 }),
        account('joint', { balance: 200 }),
        account('wallet', { balance: 900, type: 'cash' }),
        account('pension', { balance: 5000, onBudget: false }),
        account('old', { balance: 70, closed: true }),
      ]),
    ).toBe(1200);
  });
});
