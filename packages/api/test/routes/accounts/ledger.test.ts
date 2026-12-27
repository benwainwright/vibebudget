import { describe, expect, it } from 'vitest';
import { NOW } from '#test/support/now.ts';
import { inAccount, seeded, spend, testApp } from '#test/support/review-fixes-fixtures.ts';

describe('matching the bank balance', () => {
  it('adds an adjustment for the difference, and refuses when the bank gave no balance', async () => {
    expect(await testApp.call.status('POST', `/accounts/${seeded.cash}/reconcile`)).toBe(400);
    await spend({ accountId: seeded.current, amount: -2500 });
    await testApp.repository.bankLinks.markSynced({
      accountId: seeded.current,
      at: NOW.toISOString(),
      bankBalance: 10_000,
    });
    const accounts = await testApp.call.body('GET', '/accounts');
    const account = accounts.find((first) => first.id === seeded.current);
    expect(account).toMatchObject({ balance: -2500, bankBalance: 10_000 });

    const matched = await testApp.call('POST', `/accounts/${seeded.current}/reconcile`);
    expect(matched.body).toMatchObject({ balance: 10_000, bankBalance: 10_000 });
    const inAccountResult = await inAccount(seeded.current);
    expect(inAccountResult.find((tx) => tx.payee === 'Balance adjustment')).toMatchObject({
      amount: 12_500,
      memo: 'To match the bank',
      date: '2026-12-14',
    });
    await testApp.call('POST', `/accounts/${seeded.current}/reconcile`);
    expect(await inAccount(seeded.current)).toHaveLength(2);
    expect(await testApp.call.status('POST', '/accounts/missing/reconcile')).toBe(404);
  });
});
