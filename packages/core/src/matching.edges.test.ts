import { describe, expect, it } from 'vitest';
import { automate, occurrences, payDays, isRecognised, targetDates } from './index.ts';
import { schedule, today } from './test/fixtures.ts';

const pay = (id: string, anchorDate: string) => schedule(id, { isSalary: true, anchorDate, amount: 1 });

const paid = (amount: number) => ({ accountId: 'a', date: '2026-12-12', amount, payee: 'Gym', memo: '' });

const rule = (id: string, fields: object) =>
  ({
    id,
    enabled: true,
    query: 'payee ~ tesco',
    payee: null,
    memo: null,
    categoryId: null,
    transferAccountId: null,
    sortOrder: 0,
    ...fields,
  }) as never;

describe('schedules and rules', () => {
  it('puts pay days in order when two salaries come', () => {
    expect(payDays({ schedules: [pay('b', '2026-12-28'), pay('a', '2026-12-18')], from: today, to: '2026-12-31' })).toEqual([
      '2026-12-18',
      '2026-12-28',
    ]);
  });

  it('keeps a first payment with its own date inside the days asked for', () => {
    const late = { frequency: 'monthly' as const, anchorDate: '2026-12-10', nextDate: '2027-01-14' };
    expect(occurrences({ schedule: late, from: '2026-11-01', to: '2026-12-09' })).toEqual([]);
    expect(occurrences({ schedule: late, from: '2026-12-10', to: '2027-01-14' })).toEqual(['2026-12-10', '2027-01-14']);
  });

  it('recognises a changed payment by its new amount, up to a tenth out, only when there’s a usual one', () => {
    const change = { due: '2026-12-10', date: '2026-12-12', amount: -2000, splits: [] };
    const gym = schedule('Gym', { amount: -1000, query: 'payee = Gym and amount = 10', changes: [change] });
    expect(isRecognised({ schedule: gym, transaction: paid(-2200) })).toBe(true);
    expect(isRecognised({ schedule: gym, transaction: paid(-2201) })).toBe(false);
    expect(isRecognised({ schedule: { ...gym, changes: [{ ...change, amount: null }] }, transaction: paid(-2000) })).toBe(false);
  });

  it('renames with the first rule that both renames and matches', () => {
    const shop = { accountId: 'a', date: today, amount: -100, payee: 'TESCO 123', memo: '' };
    const rules = [
      rule('memo', { memo: 'Food' }),
      rule('other', { payee: 'Shell', query: 'payee ~ shell' }),
      rule('name', { payee: 'Tesco' }),
    ];
    expect(automate({ transaction: shop, rules, recurring: [] })).toMatchObject({ payee: 'Tesco', memo: 'Food' });
  });

  it('gives target dates only up to the day asked for, over many years', () => {
    const rule = { kind: 'custom' as const, dueDate: '2027-03-31', repeat: false, every: 1, unit: 'month' as const };
    expect(targetDates({ rule, start: '2026-12-01', to: '2026-12-31' })).toEqual([]);
    expect(targetDates({ rule: { ...rule, kind: 'yearly', repeat: true, unit: 'year' }, start: '2036-01-01', to: '2036-12-31' })).toEqual([
      '2036-03-31',
    ]);
    expect(targetDates({ rule: { ...rule, repeat: true }, start: '2029-02-01', to: '2029-04-30' })).toEqual([
      '2029-02-28',
      '2029-03-31',
      '2029-04-30',
    ]);
  });
});
