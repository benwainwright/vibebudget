import { describe, expect, it } from 'bun:test';
import type { ImportedTransaction } from '#src/repository/shared.ts';
import { bankSends, inAccount, seeded, testApp, typeIn } from '#test/support/hand-entered-fixtures.ts';
import { linkMonzo } from '#test/support/link-monzo.ts';
import { replacePending } from '#test/support/replace-pending.ts';
import { deleteWhileUnlinked } from '#test/support/delete-while-unlinked.ts';

const pending = (fields: Partial<ImportedTransaction> = {}): ImportedTransaction => ({
  importId: 'p1',
  date: '2026-12-15',
  amount: -1250,
  payee: 'PRET',
  memo: 'card',
  ...fields,
});

const waits = (...payments: ImportedTransaction[]) =>
  replacePending({ repository: testApp.repository, accountId: seeded.bankAccount }, payments);

const settle = (id: string) => testApp.call('POST', `/transactions/${id}/settle`);

describe('settling a pending payment by hand', () => {
  it('takes the mark off for good, and the bank’s settling it later only corrects it', async () => {
    await waits(pending());
    const [waiting] = await inAccount();
    expect(waiting).toMatchObject({ pending: true });
    await testApp.call('PATCH', `/transactions/${waiting!.id}`, { categoryId: seeded.food });
    const settled = await settle(waiting!.id);
    expect(settled).toMatchObject({ status: 200, body: { id: waiting!.id, amount: -1250, categoryId: seeded.food, memo: 'card' } });
    expect(settled.body).not.toHaveProperty('pending');

    await waits(pending({ amount: -1300 }));
    const [still] = await inAccount();
    expect(still).toMatchObject(settled.body);
    expect(still).not.toHaveProperty('pending');

    expect(await bankSends('p1', { payee: 'PRET', amount: -1400, date: '2026-12-16' })).toEqual([]);
    const corrected = { id: waiting!.id, amount: -1400, date: '2026-12-16', categoryId: seeded.food };
    expect(await inAccount()).toEqual<unknown>([expect.objectContaining(corrected)]);
    await bankSends('p1', { payee: 'PRET', amount: -1500 });
    expect(await inAccount()).toEqual<unknown>([expect.objectContaining(corrected)]);
  });

  it('changes nothing when it’s settled already, and says when there’s no such payment', async () => {
    await waits(pending());
    const [waiting] = await inAccount();
    const { body } = await settle(waiting!.id);
    expect(await settle(waiting!.id)).toMatchObject({ status: 200, body });
    expect(await settle('nope')).toHaveProperty('status', 404);
  });

  it('works on one paired with one typed in', async () => {
    const { body: typed } = await typeIn({ payee: 'Pret' });
    await waits(pending());
    expect(await settle(typed.id)).toMatchObject({ status: 200, body: { id: typed.id, payee: 'Pret', categoryId: seeded.food } });
    expect(await inAccount()).toHaveLength(1);
  });

  it('leaves a deleted one gone', async () => {
    await waits(pending());
    const [waiting] = await inAccount();
    await deleteWhileUnlinked(testApp.repository, waiting!.id);
    await waits(pending());
    await bankSends('p1');
    expect(await inAccount()).toEqual([]);
  });
});

describe('settling by hand with Monzo', () => {
  it('doesn’t mark it as pending again, nor bring it in twice once Monzo settles it', async () => {
    const accountId = await linkMonzo(testApp);
    const cart = async () => {
      const { items } = await testApp.call.body('GET', `/transactions?accountId=${accountId}`);
      return items.filter((tx) => tx.payee === 'Coffee Cart');
    };
    const [waiting] = await cart();
    const { body: settled } = await settle(waiting!.id);
    await testApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await cart()).toEqual<unknown>([expect.objectContaining({ id: settled.id })]);
    expect(await cart()).not.toEqual([expect.objectContaining({ pending: true })]);
    await testApp.monzoMock.request('/mock/settle', { method: 'POST' });
    await testApp.call('POST', `/accounts/${accountId}/sync`);
    expect(await cart()).toEqual<unknown>([expect.objectContaining({ id: settled.id, amount: -350 })]);
  });
});
