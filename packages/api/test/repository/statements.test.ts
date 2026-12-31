import { describe, expect, it } from 'bun:test';
import { inAccount, seeded, testApp } from '#test/support/review-fixes-fixtures.ts';

const potMove = (importId: string) => ({ importId, date: '2026-11-20', amount: -500, payee: 'Pot', memo: '', potTransfer: true });

const addMoves = (...importIds: string[]) =>
  testApp.repository.statements.addEarlierPotMoves(
    seeded.current,
    importIds.map((importId) => potMove(importId)),
  );

const listHistoryAccounts = async () => {
  const accounts = await testApp.repository.accounts.listAccounts();
  return accounts.filter(({ name }) => name === 'Current: earlier pot moves').map(({ id }) => id);
};

describe('the account that holds earlier pot moves', () => {
  it('is used again for more of them', async () => {
    await addMoves('m1');
    const made = await listHistoryAccounts();
    expect(made).toHaveLength(1);
    await addMoves('m2');
    expect(await listHistoryAccounts()).toEqual(made);
  });

  it('is made again once it’s been deleted', async () => {
    await addMoves('m1');
    const [deleted] = await listHistoryAccounts();
    await testApp.repository.accounts.deleteAccount(deleted!);
    expect(await addMoves('m2')).toBe(1);
    const [again] = await listHistoryAccounts();
    expect(again).not.toBe(deleted);
    expect(await inAccount(seeded.current)).toMatchObject([
      { amount: -500, transferAccountId: again },
      { amount: -500, transferAccountId: null },
    ]);
  });
});
