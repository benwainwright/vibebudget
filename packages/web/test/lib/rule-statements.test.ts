import {
  type Account,
  type Category,
  INCOME_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
} from '@budget/core';
import { describe, expect, it } from 'vitest';
import { readStatement, statementOf } from '#src/lib/rule-statements.ts';

const category = (id: string, name: string): Category => ({
  id,
  groupId: 'g',
  name,
  sortOrder: 1,
  hidden: false,
  potId: null,
});

const account = (fields: Pick<Account, 'id' | 'name'>) => ({ closed: false, ...fields }) as Account;

const categories = [
  category('food', 'Food'),
  category('bills', 'Bills'),
  category('other-bills', 'Bills'),
];

const accounts = [
  { ...account({ id: 'shut', name: 'Savings' }), closed: true },
  account({ id: 'savings', name: 'Savings' }),
  account({ id: 'isa', name: 'ISA' }),
  account({ id: 'other-isa', name: 'ISA' }),
];

const read = (text: string, was?: Parameters<typeof readStatement>[0]['was']) =>
  readStatement({ text, categories, accounts, was });

const written = (changes: Partial<Parameters<typeof statementOf>[0]['rule']>) =>
  statementOf({
    rule: {
      query: 'payee = Shop',
      categoryId: null,
      transferAccountId: null,
      payee: null,
      memo: null,
      ...changes,
    },
    categories,
    accounts,
  });

describe('writing a rule as a statement', () => {
  it('names the category, the account or Ready to Assign', () => {
    expect(written({ categoryId: 'bills' })).toContain('Bills');
    expect(written({ categoryId: 'bills' })).not.toContain('Food');
    expect(written({ categoryId: 'gone' })).toContain('gone');
    expect(written({ categoryId: INCOME_CATEGORY_ID })).toContain('Ready to Assign');
    expect(written({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'isa' })).toContain(
      'ISA',
    );
    expect(written({ categoryId: 'food', transferAccountId: 'isa' })).toContain('Food');
  });

  it('reads back as the rule it was written from', () => {
    for (const rule of [
      {
        query: 'payee = Shop',
        categoryId: 'food',
        transferAccountId: null,
        payee: 'Corner shop',
        memo: 'Snacks',
      },
      {
        query: 'payee = Shop',
        categoryId: TRANSFER_CATEGORY_ID,
        transferAccountId: 'savings',
        payee: null,
        memo: null,
      },
      {
        query: 'payee = Shop',
        categoryId: INCOME_CATEGORY_ID,
        transferAccountId: null,
        payee: null,
        memo: null,
      },
      {
        query: 'payee = Shop',
        categoryId: null,
        transferAccountId: null,
        payee: 'Corner shop',
        memo: null,
      },
    ]) {
      expect(read(statementOf({ rule, categories, accounts }))).toEqual({ ok: true, rule });
    }
  });
});

describe('reading a statement', () => {
  it('finds a category or account however its name is typed', () => {
    expect(read(written({ categoryId: 'food' }).replace('Food', '" fOOD "'))).toMatchObject({
      rule: { categoryId: 'food' },
    });
    expect(
      read(
        written({ categoryId: INCOME_CATEGORY_ID }).replace('Ready to Assign', 'ready to assign'),
      ),
    ).toMatchObject({
      rule: { categoryId: INCOME_CATEGORY_ID },
    });
  });

  it('keeps the one the rule already had when two share a name', () => {
    const text = written({ categoryId: 'bills' });
    expect(read(text)).toMatchObject({ rule: { categoryId: 'bills' } });
    expect(read(text, { categoryId: 'other-bills' })).toMatchObject({
      rule: { categoryId: 'other-bills' },
    });
    const transfer = written({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'isa' });
    expect(read(transfer, { transferAccountId: 'other-isa' })).toMatchObject({
      rule: { transferAccountId: 'other-isa' },
    });
  });

  it('passes over a closed account', () => {
    const transfer = written({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'savings' });
    expect(read(transfer, { transferAccountId: 'shut' })).toMatchObject({
      rule: { transferAccountId: 'savings' },
    });
  });

  it('trims the payee and memo it sets', () => {
    expect(
      read(
        written({ payee: 'Shop A', memo: 'Note B' })
          .replace('Shop A', ' Shop A ')
          .replace('Note B', ' Note B '),
      ),
    ).toMatchObject({
      rule: { payee: 'Shop A', memo: 'Note B' },
    });
  });

  it('says what it couldn’t find or read', () => {
    expect(read(written({ categoryId: 'food' }).replace('Food', 'Nowhere'))).toEqual({
      ok: false,
      message: 'There’s no category called Nowhere',
    });
    expect(
      read(
        written({ categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'isa' }).replace(
          'ISA',
          'Nowhere',
        ),
      ),
    ).toEqual({
      ok: false,
      message: 'There’s no open account called Nowhere',
    });
    expect(read('nonsense')).toHaveProperty('ok', false);
  });
});
