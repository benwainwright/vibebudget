import { describe, expect, it } from 'vitest';
import {
  type Explainable,
  explainCategory,
  type RecurringTransaction,
  type Rule,
  SPLIT_CATEGORY_ID,
  TRANSFER_CATEGORY_ID,
} from '#src/index.ts';

const tx = (overrides: Partial<Explainable> = {}): Explainable => ({
  accountId: 'acc-1',
  date: '2026-12-14',
  amount: -1599,
  payee: 'Netflix',
  memo: '',
  categoryId: null,
  categoryByHand: false,
  recurringId: null,
  ...overrides,
});

const rule = (id: string, overrides: Partial<Rule> = {}): Rule => ({
  id,
  name: id,
  sortOrder: 0,
  enabled: true,
  query: 'payee ~ netflix',
  categoryId: 'fun',
  transferAccountId: null,
  payee: null,
  memo: null,
  ...overrides,
});

const schedule = (
  id: string,
  overrides: Partial<RecurringTransaction> = {},
): RecurringTransaction => ({
  id,
  name: id,
  frequency: 'monthly',
  categoryId: 'subs',
  query: 'payee ~ netflix',
  sortOrder: 0,
  amount: null,
  anchorDate: null,
  nextDate: null,
  isSalary: false,
  ...overrides,
});

const renameOf = (transaction: Partial<Explainable>, rules: Rule[]) =>
  explainCategory({ transaction: tx(transaction), rules, recurring: [], payeeCategoryId: null })
    .rename;

describe('explaining a category', () => {
  it('puts a schedule with a category before every rule', () => {
    const why = explainCategory({
      transaction: tx({ categoryId: 'subs', recurringId: 's1' }),
      rules: [rule('r1'), rule('r2', { query: 'payee ~ spotify' })],
      recurring: [schedule('s1'), schedule('s2')],
      payeeCategoryId: 'other',
    });
    expect(why).toEqual({
      categoryId: 'subs',
      rename: null,
      otherLinkedSchedule: null,
      schedules: [
        { id: 's1', name: 's1', categoryId: 'subs', outcome: 'sets-category' },
        { id: 's2', name: 's2', categoryId: 'subs', outcome: 'earlier-schedule' },
      ],
      rules: [
        {
          id: 'r1',
          name: 'r1',
          categoryId: 'fun',
          transferAccountId: null,
          outcome: 'schedule-first',
        },
      ],
      payeeCategoryId: 'other',
      automaticCategoryId: 'subs',
      source: 'schedule',
    });
  });

  it('lets the first rule decide when the schedule has no category, and says what every matching rule did', () => {
    const why = explainCategory({
      transaction: tx({ categoryId: 'fun' }),
      rules: [
        rule('off', { enabled: false }),
        rule('rename', { categoryId: null, payee: 'Netflix' }),
        rule('rename-later', { categoryId: null, payee: 'NF' }),
        rule('to-self', { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: 'acc-1' }),
        rule('first'),
        rule('second', { categoryId: 'misc' }),
      ],
      recurring: [
        schedule('s1', { categoryId: null }),
        schedule('unused', { query: 'payee ~ spotify' }),
      ],
      payeeCategoryId: null,
    });
    expect(why.schedules).toEqual([
      { id: 's1', name: 's1', categoryId: null, outcome: 'links-only' },
    ]);
    expect(why.rules.map(({ id, outcome }) => [id, outcome])).toEqual([
      ['off', 'disabled'],
      ['rename', 'no-category'],
      ['rename-later', 'no-category'],
      ['to-self', 'same-account'],
      ['first', 'sets-category'],
      ['second', 'earlier-rule'],
    ]);
    expect(why).toMatchObject({ automaticCategoryId: 'fun', source: 'rule' });
  });

  describe('the payee’s name', () => {
    const tidy = rule('tidy', { categoryId: null, payee: 'Netflix', query: 'payee = "NFLX 123"' });

    it('names the rule that changed the bank’s name, though it no longer matches the new one', () => {
      const others = [
        rule('off', { ...tidy, id: 'off', name: 'off', enabled: false }),
        rule('other', { payee: 'Something else' }),
      ];
      expect(renameOf({ bankPayee: 'NFLX 123' }, [...others, tidy])).toEqual({
        from: 'NFLX 123',
        ruleName: 'tidy',
      });
      expect(
        renameOf({ bankPayee: 'NFLX 123', payee: 'Transfer', originalPayee: 'Netflix' }, [tidy]),
      ).toEqual({
        from: 'NFLX 123',
        ruleName: 'tidy',
      });
    });

    it('blames no rule for a name that none gives, or that the bank sent', () => {
      expect(renameOf({ bankPayee: 'NFLX 999' }, [tidy])).toEqual({
        from: 'NFLX 999',
        ruleName: null,
      });
      expect(renameOf({ bankPayee: 'Netflix' }, [tidy])).toBeNull();
    });

    it('offers the rule that gives this name when the bank’s was never kept', () => {
      expect(renameOf({}, [tidy])).toEqual({ from: null, ruleName: 'tidy' });
      expect(renameOf({}, [rule('r1')])).toBeNull();
    });

    it('finds the rules and schedules that matched the bank’s name', () => {
      const why = explainCategory({
        transaction: tx({ bankPayee: 'NFLX 123', categoryId: 'fun' }),
        rules: [rule('by-bank-name', { query: 'payee ~ nflx' })],
        recurring: [schedule('s1', { categoryId: null, query: 'payee ~ nflx' })],
        payeeCategoryId: null,
      });
      expect(why).toMatchObject({
        source: 'rule',
        rules: [{ id: 'by-bank-name', outcome: 'sets-category' }],
        schedules: [{ id: 's1', outcome: 'links-only' }],
      });
    });
  });

  it('falls back on the payee’s last category only when nothing else gives one', () => {
    expect(
      explainCategory({
        transaction: tx({ categoryId: 'fun' }),
        rules: [],
        recurring: [],
        payeeCategoryId: 'fun',
      }).source,
    ).toBe('payee');

    expect(
      explainCategory({
        transaction: tx({ categoryId: 'fun' }),
        rules: [rule('r1', { categoryId: 'misc' })],
        recurring: [],
        payeeCategoryId: 'fun',
      }).source,
    ).toBe('other');
  });

  it('tells splits, no category and a category from elsewhere apart', () => {
    expect(
      explainCategory({
        transaction: tx({ categoryId: SPLIT_CATEGORY_ID }),
        rules: [],
        recurring: [],
        payeeCategoryId: null,
      }).source,
    ).toBe('split');
    expect(
      explainCategory({
        transaction: tx(),
        rules: [rule('r1')],
        recurring: [],
        payeeCategoryId: null,
      }),
    ).toMatchObject({
      source: 'none',
      automaticCategoryId: 'fun',
    });
    expect(
      explainCategory({
        transaction: tx({ categoryId: 'chosen' }),
        rules: [],
        recurring: [],
        payeeCategoryId: null,
      }).source,
    ).toBe('other');
    expect(
      explainCategory({
        transaction: tx({ categoryId: 'chosen', categoryByHand: true }),
        rules: [rule('r1')],
        recurring: [],
        payeeCategoryId: 'chosen',
      }).source,
    ).toBe('hand');
  });

  it('names the schedule it is linked to when another matches first now', () => {
    const recurring = [
      schedule('s1'),
      schedule('old', { name: 'Old Netflix', query: 'payee ~ spotify' }),
    ];
    expect(
      explainCategory({
        transaction: tx({ recurringId: 'old' }),
        rules: [],
        recurring,
        payeeCategoryId: null,
      }).otherLinkedSchedule,
    ).toBe('Old Netflix');
    expect(
      explainCategory({
        transaction: tx({ recurringId: 'gone' }),
        rules: [],
        recurring,
        payeeCategoryId: null,
      }).otherLinkedSchedule,
    ).toBeNull();
  });
});
