import { describe, expect, it } from 'vitest';
import { add, inAccount, seeded, testApp } from '#test/support/review-fixes-fixtures.ts';

describe('importing an export', () => {
  it('brings back every transaction, with transfers’ two sides joined', async () => {
    await add({
      accountId: seeded.current,
      date: '2026-12-01',
      amount: -900,
      payee: 'Move',
      extra: { transferAccountId: seeded.cash },
    });
    await testApp.repository.imports.importNew(
      seeded.current,
      Array.from({ length: 1201 }, (_item, index) => ({
        importId: `p${String(index)}`,
        date: '2026-12-02',
        amount: -1,
        payee: 'Shop',
        memo: '',
      })),
    );
    const file = await testApp.repository.copies.exportAll(new Date());
    const summary = await testApp.repository.copies.importAll(file);
    expect(summary).toMatchObject({ transactions: 1203, accounts: 3 });
    const again = await testApp.repository.copies.exportAll(new Date());
    expect(again.tables.transactions).toHaveLength(1203);
    const [side] = await inAccount(seeded.cash);
    await testApp.call('PATCH', `/transactions/${side!.id}`, { amount: 700 });
    const { items } = await testApp.call.body(
      'GET',
      `/transactions?accountId=${seeded.current}&sort=amount&order=asc`,
    );
    expect(items[0]).toMatchObject({ amount: -700, transferAccountId: seeded.cash });
    await testApp.call('DELETE', `/transactions/${items[0]!.id}`);
    expect(await testApp.repository.transactions.listTransactions()).toHaveLength(1201);
  });
});
