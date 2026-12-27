import { vi } from 'vitest';
import { MonzoClient } from '#src/monzo/client.ts';

type Transactions = MonzoClient['transactions'];
type Pots = MonzoClient['pots'];

export function wrapTransactions(
  wrap: (ask: Transactions, asked: Parameters<Transactions>[0]) => ReturnType<Transactions>,
): void {
  const original = Reflect.get(MonzoClient.prototype, 'transactions');
  vi.spyOn(MonzoClient.prototype, 'transactions').mockImplementation(function (
    this: MonzoClient,
    asked,
  ) {
    return wrap((input) => original.call(this, input), asked);
  });
}

export function wrapPots(
  wrap: (pots: Awaited<ReturnType<Pots>>) => Awaited<ReturnType<Pots>>,
): void {
  const original = Reflect.get(MonzoClient.prototype, 'pots');
  vi.spyOn(MonzoClient.prototype, 'pots').mockImplementation(async function (
    this: MonzoClient,
    ...asked
  ) {
    return wrap(await original.apply(this, asked));
  });
}
