import { inTextOrder } from '@budget/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MonzoProvider } from '#src/monzo/provider.ts';
import { link, monzoApp, seeded, sync } from '#test/support/quick-sync-fixtures.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

const bill = (importId: string, date: string) => ({
  importId,
  date,
  amount: -900,
  payee: importId,
  memo: '',
  potId: 'pot_mock_holiday',
});

describe('a bill paid from a pot, on a quick sync', () => {
  beforeEach(link);

  it('isn’t given a move of its own when the bank’s may be from before the days it asked for', async () => {
    const read = Reflect.get(MonzoProvider.prototype, 'read');
    vi.spyOn(MonzoProvider.prototype, 'read').mockImplementation(async function (
      this: MonzoProvider,
      ...arguments_
    ) {
      const reading = await read.apply(this, arguments_);
      return {
        ...reading,
        transactions: [
          ...reading.transactions,
          bill('early', '2026-12-10'),
          bill('late', '2026-12-13'),
        ],
      };
    });
    await sync();
    const imports = await monzoApp.repository.imports.knownImports(seeded.monzo, [
      'early',
      'early:from-pot',
      'late',
      'late:from-pot',
    ]);
    expect([...imports].toSorted(inTextOrder)).toEqual(['early', 'late', 'late:from-pot']);
  });
});
