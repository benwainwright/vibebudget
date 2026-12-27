import { describe, expect, it } from 'vitest';
import { monzoApp, seed } from '#test/support/payees-fixtures.ts';

const merge = (payees: string[], { withRule = true } = {}) =>
  monzoApp.call.body('POST', '/payees/merge', { payees, name: 'Tesco', addRules: withRule });

const rules = async () => {
  const saved = await monzoApp.repository.rules.listRules();
  return saved.map(({ name, query, payee, enabled }) => ({ name, query, payee, enabled }));
};

describe('the rule that merging payees makes', () => {
  it('is switched on, and gains the payees merged later', async () => {
    const { spend } = await seed();
    for (const payee of ['TESCO 1', 'TESCO 2', 'TESCO 3', 'Tesco']) {
      await spend(payee);
    }
    await merge(['TESCO 1']);
    const made = { name: 'Rename to Tesco', payee: 'Tesco', enabled: true };
    expect(await rules()).toEqual([{ ...made, query: 'payee = "TESCO 1"' }]);
    await merge(['TESCO 2', 'TESCO 3']);
    expect(await rules()).toEqual([
      { ...made, query: 'payee in ["TESCO 1", "TESCO 2", "TESCO 3"]' },
    ]);
  });

  it.each(['memo = "groceries"', 'memo in ["food", "drink"]', 'payee ~ "tes"'])(
    'is a new one when a rule with its name looks for “%s”',
    async (query) => {
      const { spend } = await seed();
      await spend('TESCO 1');
      const yours = { name: 'Rename to Tesco', query, payee: 'Tesco' };
      await monzoApp.call.body('POST', '/rules', yours);
      await merge(['TESCO 1']);
      expect(await rules()).toEqual([
        { ...yours, query: 'payee = "TESCO 1"', enabled: true },
        { ...yours, enabled: true },
      ]);
    },
  );

  it('is a new one when a rule with its name renames to something else', async () => {
    const { spend } = await seed();
    await spend('TESCO 1');
    await monzoApp.call.body('POST', '/rules', {
      name: 'Rename to Tesco',
      query: 'payee = "ASDA"',
      payee: 'Asda',
    });
    await merge(['TESCO 1']);
    expect(await rules()).toMatchObject([
      { payee: 'Tesco', query: 'payee = "TESCO 1"' },
      { payee: 'Asda', query: 'payee = "ASDA"' },
    ]);
  });

  it('isn’t made unless asked for, nor for a payment without a payee', async () => {
    const { spend } = await seed();
    await spend('TESCO 1');
    expect(await merge(['TESCO 1'], { withRule: false })).toMatchObject({ renamed: 1, rules: [] });
    expect(await merge(['Tesco'])).toMatchObject({ renamed: 0, rules: [] });
    expect(
      await monzoApp.repository.payees.mergePayees({
        payees: [' '],
        name: 'Tesco',
        addRules: true,
      }),
    ).toEqual({
      renamed: 0,
      rules: [],
    });
    expect(await rules()).toEqual([]);
  });
});

describe('payees', () => {
  it('have the same category whatever their capitals, and none without a name', async () => {
    const { food, account } = await seed();
    const fields = { accountId: account, date: '2026-12-01', amount: -1, categoryId: food };
    await monzoApp.call('POST', '/transactions', { ...fields, payee: 'Costa COFFEE' });
    await monzoApp.call('POST', '/transactions', { ...fields, payee: '' });
    const { payees } = monzoApp.repository;
    expect(await payees.payeeCategories(['COSTA coffee', '', 'Nero'])).toEqual(
      new Map([['costa coffee', food]]),
    );
    expect(await payees.payeeCategories([''])).toEqual(new Map());
  });

  it('lose their tags when they’re all taken away, and gain none by merging', async () => {
    const { payees } = monzoApp.repository;
    await payees.setPayeeTags({ payee: 'Tesco', tags: ['food'] });
    await payees.setPayeeTags({ payee: 'Tesco', tags: [] });
    expect(await payees.payeeTagMap()).toEqual(new Map());
    await payees.mergePayees({ payees: ['TESCO 1'], name: 'Tesco', addRules: false });
    expect(await payees.payeeTagMap()).toEqual(new Map());
  });
});
