import { vi } from 'bun:test';
import { MonzoClient } from '#src/monzo/client.ts';

type Transactions = MonzoClient['listTransactions'];
type Pots = MonzoClient['listPots'];

export function wrapTransactions(wrap: (ask: Transactions, asked: Parameters<Transactions>[0]) => ReturnType<Transactions>): void {
  const original = Reflect.get(MonzoClient.prototype, 'listTransactions');
  vi.spyOn(MonzoClient.prototype, 'listTransactions').mockImplementation(function (this: MonzoClient, asked) {
    return wrap((input) => original.call(this, input), asked);
  });
}

export function wrapPots(wrap: (pots: Awaited<ReturnType<Pots>>) => Awaited<ReturnType<Pots>>): void {
  const original = Reflect.get(MonzoClient.prototype, 'listPots');
  vi.spyOn(MonzoClient.prototype, 'listPots').mockImplementation(async function (this: MonzoClient, ...asked) {
    return wrap(await original.apply(this, asked));
  });
}
