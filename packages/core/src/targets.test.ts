import { describe, expect, it } from 'vitest';
import { isShortTarget, nextYearlyDate, ruleOf, shareDate, targetDates, targetMonth, type TargetRule } from './index.ts';

const rule = (overrides: Partial<TargetRule>): TargetRule => ({
  kind: 'custom',
  mode: 'add',
  amount: 4600,
  dueDate: '2026-12-05',
  repeat: true,
  every: 1,
  unit: 'week',
  ...overrides,
});
const nothing = { assignedIn: () => 0, leftover: 0 };

describe('targetDates', () => {
  it('steps days, weeks, months and years from the due date', () => {
    expect(targetDates(rule({}), '2026-12-01', '2026-12-31')).toEqual(['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']);
    expect(targetDates(rule({ unit: 'day', every: 10 }), '2026-11-20', '2026-12-20')).toEqual(['2026-12-05', '2026-12-15']);
    // The 31st is the last day of shorter months.
    expect(targetDates(rule({ unit: 'month', dueDate: '2026-01-31' }), '2026-02-01', '2026-04-30')).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    // A custom one says when it's first due. Any date the others fall on will do, so theirs go back before it.
    const yearly = rule({ unit: 'year', dueDate: '2027-01-01' });
    expect(targetDates(yearly, '2025-06-01', '2028-06-01')).toEqual(['2027-01-01', '2028-01-01']);
    expect(targetDates({ ...yearly, kind: 'yearly' }, '2025-06-01', '2028-06-01')).toEqual(['2026-01-01', '2027-01-01', '2028-01-01']);
    expect(targetDates(rule({ repeat: false }), '2026-12-01', '2026-12-31')).toEqual(['2026-12-05']);
    expect(targetDates(rule({ repeat: false }), '2027-01-01', '2027-01-31')).toEqual([]);
    // Both ends count.
    for (const [from, to] of [
      ['2026-12-05', '2026-12-08'],
      ['2026-12-01', '2026-12-05'],
    ] as const) {
      expect(targetDates(rule({}), from, to)).toEqual(['2026-12-05']);
      expect(targetDates(rule({ repeat: false }), from, to)).toEqual(['2026-12-05']);
      expect(targetDates(rule({ unit: 'month' }), from, to)).toEqual(['2026-12-05']);
    }
    // Targets from before kinds were monthly, due on the last day.
    expect(targetDates(ruleOf({ amount: 100 }), '2026-02-01', '2026-02-28')).toEqual(['2026-02-28']);
  });

  it('knows which targets come round at least monthly', () => {
    expect(isShortTarget(rule({}))).toBe(true);
    expect(isShortTarget(rule({ unit: 'week', every: 4 }))).toBe(true);
    expect(isShortTarget(rule({ unit: 'week', every: 5 }))).toBe(false);
    expect(isShortTarget(rule({ unit: 'day', every: 31 }))).toBe(true);
    expect(isShortTarget(rule({ unit: 'day', every: 32 }))).toBe(false);
    expect(isShortTarget(rule({ unit: 'month' }))).toBe(true);
    expect(isShortTarget(rule({ unit: 'month', every: 2 }))).toBe(false);
    expect(isShortTarget(rule({ unit: 'year' }))).toBe(false);
    expect(isShortTarget(rule({ repeat: false }))).toBe(false);
  });
});

describe('targetMonth', () => {
  it('asks for a weekly target each week, counting leftovers only to refill', () => {
    const funding = { assignedIn: () => 5000, leftover: 3000 };
    expect(targetMonth(rule({}), '2026-01', '2026-12', funding)).toEqual({
      need: 18400,
      funded: 5000,
      dates: ['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26'],
      // A week at a time, all of them by the end of the month.
      progress: { saved: 5000, total: 18400, steps: 4, step: 4, due: 18400 },
    });
    expect(targetMonth(rule({ mode: 'refill' }), '2026-01', '2026-12', funding).funded).toBe(8000);
  });

  it('spreads a yearly target over the months up to when it’s due, from when it was set', () => {
    const yearly = rule({ unit: 'year', dueDate: '2027-01-01', amount: 12000 });
    // Set in December: December and January share it.
    expect(targetMonth(yearly, '2026-12', '2026-12', nothing)).toEqual({
      need: 6000,
      funded: 0,
      dates: [],
      // Of the whole £120, half should be found by the end of December.
      progress: { saved: 0, total: 12000, steps: 2, step: 1, due: 6000 },
    });
    expect(targetMonth(yearly, '2026-12', '2027-01', { assignedIn: (month) => (month === '2026-12' ? 6000 : 0), leftover: 0 })).toEqual({
      need: 6000,
      funded: 0,
      dates: ['2027-01-01'],
      progress: { saved: 6000, total: 12000, steps: 2, step: 2, due: 12000 },
    });
    // Set long ago: the next year runs from February to January, so it's a twelfth a month.
    expect(targetMonth(yearly, '2020-01', '2027-02', nothing).need).toBe(1000);
    expect(targetMonth(yearly, '2020-01', '2027-02', nothing).progress).toMatchObject({ steps: 12, step: 1 });
    // Ten months of £5 leave £70 for December and January; to refill, what's there counts.
    expect(targetMonth(yearly, '2020-01', '2027-12', { assignedIn: () => 500, leftover: 0 }).need).toBe(3500);
    const refill = targetMonth({ ...yearly, mode: 'refill' }, '2020-01', '2027-12', { assignedIn: () => 0, leftover: 10000 });
    expect(refill.need).toBe(1000);
    expect(refill.progress).toEqual({ saved: 10000, total: 12000, steps: 12, step: 11, due: 11000 });
  });

  it('counts only what was assigned since it was last due, every few months as well as yearly', () => {
    // Due 15 December, then 15 March: what November had went on December's.
    const quarterly = rule({ unit: 'month', every: 3, dueDate: '2026-12-15', amount: 9000 });
    const funding = { assignedIn: (month: string) => ({ '2026-11': 9000, '2027-01': 2000 })[month] ?? 0, leftover: 0 };
    expect(targetMonth(quarterly, '2020-01', '2027-01', funding).need).toBe(3000);
    expect(targetMonth(quarterly, '2020-01', '2027-02', funding)).toMatchObject({
      need: 3500,
      progress: { saved: 2000, steps: 3, step: 2 },
    });
  });

  it('spreads every few months, and stops once a one-off is past', () => {
    expect(targetMonth(rule({ unit: 'month', every: 3, dueDate: '2026-12-15', amount: 9000 }), '2020-01', '2027-01', nothing).need).toBe(
      3000,
    );
    expect(targetMonth(rule({ unit: 'week', every: 6, dueDate: '2026-12-15', amount: 9000 }), '2020-01', '2027-01', nothing).need).toBe(
      9000,
    );
    // Every 40 days from 15 December: next due 24 January, last due in December, so January has it all.
    expect(targetMonth(rule({ unit: 'day', every: 40, dueDate: '2026-12-15', amount: 9000 }), '2020-01', '2027-01', nothing)).toEqual({
      need: 9000,
      funded: 0,
      dates: ['2027-01-24'],
      progress: { saved: 0, total: 9000, steps: 1, step: 1, due: 9000 },
    });
    const once = rule({ repeat: false, dueDate: '2027-02-10', amount: 9000 });
    expect(targetMonth(once, '2026-12', '2026-12', nothing).need).toBe(3000);
    expect(targetMonth(once, '2026-12', '2026-12', nothing).progress).toEqual({ saved: 0, total: 9000, steps: 3, step: 1, due: 3000 });
    expect(targetMonth(once, '2026-12', '2027-03', nothing)).toEqual({ need: 0, funded: 0, dates: [], progress: null });
  });
});

describe('shareDate', () => {
  const long = (fields: Partial<TargetRule>) => rule({ kind: 'custom', unit: 'month', every: 3, ...fields });

  it('is the day of the month the target is due, or the last day of a shorter month', () => {
    expect(shareDate(long({ dueDate: '2027-03-31' }), '2027-02')).toBe('2027-02-28');
    expect(shareDate(long({ dueDate: '2027-03-31' }), '2027-05')).toBe('2027-05-31');
    expect(shareDate(long({ dueDate: '2027-09-26', repeat: false }), '2026-12')).toBe('2026-12-26');
    // Every so many weeks, it's the day it's next due.
    expect(shareDate(long({ dueDate: '2027-01-10', unit: 'week', every: 6 }), '2027-01')).toBe('2027-01-10');
    expect(shareDate(long({ dueDate: '2027-01-10', unit: 'week', every: 6 }), '2027-02')).toBe('2027-02-21');
  });

  it('is nothing once a target that doesn’t repeat is past', () => {
    expect(shareDate(long({ dueDate: '2026-11-26', repeat: false }), '2026-12')).toBeNull();
  });
});

describe('nextYearlyDate', () => {
  const yearly = (dueDate: string) => ({ ...rule({ kind: 'yearly', unit: 'year' }), dueDate });

  it('keeps the due date until its month is over, then moves on a year at a time', () => {
    expect(nextYearlyDate(yearly('2027-04-01'), '2027-03')).toBe('2027-04-01');
    expect(nextYearlyDate(yearly('2027-04-01'), '2027-04')).toBe('2027-04-01');
    expect(nextYearlyDate(yearly('2027-04-01'), '2027-05')).toBe('2028-04-01');
    expect(nextYearlyDate(yearly('2027-04-01'), '2029-05')).toBe('2030-04-01');
    // One that starts more than a year from now isn't brought forward.
    expect(nextYearlyDate(yearly('2029-04-01'), '2027-03')).toBe('2029-04-01');
  });

  it('uses the end of February in years without a 29th', () => {
    expect(nextYearlyDate(yearly('2028-02-29'), '2028-03')).toBe('2029-02-28');
  });
});

describe('a custom target before it is first due', () => {
  const nothing = { assignedIn: () => 0, leftover: 0 };

  it('saves for its first date, not one a repeat earlier', () => {
    const insurance = rule({ unit: 'year', dueDate: '2028-03-01', amount: 16000 });
    // December 2026 to March 2028 is 16 months.
    const { need, progress } = targetMonth(insurance, '2026-12', '2026-12', nothing);
    expect(need).toBe(1000);
    expect(progress).toMatchObject({ step: 1, steps: 16, due: 1000 });
    // Once it's been due, it runs from one date to the next.
    expect(targetMonth(insurance, '2026-12', '2028-04', nothing).progress).toMatchObject({ step: 1, steps: 12 });
  });

  it('asks for nothing before a frequent one starts', () => {
    const weekly = rule({ dueDate: '2027-01-16' });
    expect(targetMonth(weekly, '2026-12', '2026-12', nothing)).toMatchObject({ need: 0, dates: [] });
    expect(targetMonth(weekly, '2026-12', '2027-01', nothing).dates).toEqual(['2027-01-16', '2027-01-23', '2027-01-30']);
  });
});
