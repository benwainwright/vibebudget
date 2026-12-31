import { describe, expect, it } from 'bun:test';
import { inAccount, seeded, testApp } from '#test/support/review-fixes-fixtures.ts';

describe('deleted bank transactions', () => {
  it('stay deleted when the bank sends them again', async () => {
    const imported = [
      { importId: 'bank-1', date: '2026-12-10', amount: -500, payee: 'Coffee', memo: '' },
      { importId: 'bank-2', date: '2026-12-11', amount: -700, payee: 'Lunch', memo: '' },
    ];
    expect(await testApp.repository.imports.importTransactions(seeded.current, imported)).toBe(2);
    const inAccountResult = await inAccount(seeded.current);
    const coffee = inAccountResult.find((tx) => tx.payee === 'Coffee');
    await testApp.call('DELETE', `/transactions/${coffee!.id}`);
    expect(await testApp.repository.imports.importTransactions(seeded.current, imported)).toBe(0);
    const updatedInAccountResult = await inAccount(seeded.current);
    expect(updatedInAccountResult.map((tx) => tx.payee)).toEqual(['Lunch']);
    expect(await testApp.repository.imports.importTransactions(seeded.cash, imported)).toBe(2);
  });
});
