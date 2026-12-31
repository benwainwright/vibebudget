import { describe, expect, it } from 'bun:test';
import {
  isShortTarget,
  getNextYearlyDate,
  buildRuleOf,
  shareDate,
  listTargetDates,
  buildTargetMonth,
  type TargetRule,
} from '#src/index.ts';
import { findValueIfKnown } from '#src/lookup.ts';

const ASKED_IN_FULL = { isSnoozedIn: () => false, computeGivenUpIn: () => 0 };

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
const nothing = { ...ASKED_IN_FULL, computeAssignedIn: () => 0, leftover: 0 };

describe('targetDates', () => {
  it('steps days, weeks, months and years from the due date', () => {
    expect(listTargetDates({ rule: rule({}), start: '2026-12-01', to: '2026-12-31' })).toEqual([
      '2026-12-05',
      '2026-12-12',
      '2026-12-19',
      '2026-12-26',
    ]);
    expect(listTargetDates({ rule: rule({ unit: 'day', every: 10 }), start: '2026-11-20', to: '2026-12-20' })).toEqual([
      '2026-12-05',
      '2026-12-15',
    ]);

    expect(listTargetDates({ rule: rule({ unit: 'month', dueDate: '2026-01-31' }), start: '2026-02-01', to: '2026-04-30' })).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);

    const yearly = rule({ unit: 'year', dueDate: '2027-01-01' });
    expect(listTargetDates({ rule: yearly, start: '2025-06-01', to: '2028-06-01' })).toEqual(['2027-01-01', '2028-01-01']);
    expect(listTargetDates({ rule: { ...yearly, kind: 'yearly' }, start: '2025-06-01', to: '2028-06-01' })).toEqual([
      '2026-01-01',
      '2027-01-01',
      '2028-01-01',
    ]);
    expect(listTargetDates({ rule: rule({ repeat: false }), start: '2026-12-01', to: '2026-12-31' })).toEqual(['2026-12-05']);
    expect(listTargetDates({ rule: rule({ repeat: false }), start: '2027-01-01', to: '2027-01-31' })).toEqual([]);

    for (const [from, to] of [
      ['2026-12-05', '2026-12-08'],
      ['2026-12-01', '2026-12-05'],
    ] as const) {
      expect(listTargetDates({ rule: rule({}), start: from, to })).toEqual(['2026-12-05']);
      expect(listTargetDates({ rule: rule({ repeat: false }), start: from, to })).toEqual(['2026-12-05']);
      expect(listTargetDates({ rule: rule({ unit: 'month' }), start: from, to })).toEqual(['2026-12-05']);
    }

    expect(listTargetDates({ rule: buildRuleOf({ amount: 100 }), start: '2026-02-01', to: '2026-02-28' })).toEqual(['2026-02-28']);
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
    const funding = { ...ASKED_IN_FULL, computeAssignedIn: () => 5000, leftover: 3000 };
    expect(buildTargetMonth({ rule: rule({}), setIn: '2026-01', month: '2026-12', funding })).toEqual({
      need: 18_400,
      funded: 5000,
      dates: ['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26'],

      progress: { saved: 5000, total: 18_400, steps: 4, step: 4, due: 18_400 },
    });
    expect(buildTargetMonth({ rule: rule({ mode: 'refill' }), setIn: '2026-01', month: '2026-12', funding }).funded).toBe(8000);
  });

  it('spreads a yearly target over the months up to when it’s due, from when it was set', () => {
    const yearly = rule({ unit: 'year', dueDate: '2027-01-01', amount: 12_000 });

    expect(buildTargetMonth({ rule: yearly, setIn: '2026-12', month: '2026-12', funding: nothing })).toEqual({
      need: 6000,
      funded: 0,
      dates: [],

      progress: { saved: 0, total: 12_000, steps: 2, step: 1, due: 6000 },
    });
    expect(
      buildTargetMonth({
        rule: yearly,
        setIn: '2026-12',
        month: '2027-01',
        funding: { ...ASKED_IN_FULL, computeAssignedIn: (month) => (month === '2026-12' ? 6000 : 0), leftover: 0 },
      }),
    ).toEqual({
      need: 6000,
      funded: 0,
      dates: ['2027-01-01'],
      progress: { saved: 6000, total: 12_000, steps: 2, step: 2, due: 12_000 },
    });

    expect(buildTargetMonth({ rule: yearly, setIn: '2020-01', month: '2027-02', funding: nothing }).need).toBe(1000);
    expect(buildTargetMonth({ rule: yearly, setIn: '2020-01', month: '2027-02', funding: nothing }).progress).toMatchObject({
      steps: 12,
      step: 1,
    });

    expect(
      buildTargetMonth({
        rule: yearly,
        setIn: '2020-01',
        month: '2027-12',
        funding: { ...ASKED_IN_FULL, computeAssignedIn: () => 500, leftover: 0 },
      }).need,
    ).toBe(3500);
    const refill = buildTargetMonth({
      rule: { ...yearly, mode: 'refill' },
      setIn: '2020-01',
      month: '2027-12',
      funding: { ...ASKED_IN_FULL, computeAssignedIn: () => 0, leftover: 10_000 },
    });
    expect(refill.need).toBe(1000);
    expect(refill.progress).toEqual({ saved: 10_000, total: 12_000, steps: 12, step: 11, due: 11_000 });
  });

  it('counts only what was assigned since it was last due, every few months as well as yearly', () => {
    const quarterly = rule({ unit: 'month', every: 3, dueDate: '2026-12-15', amount: 9000 });
    const funding = {
      ...ASKED_IN_FULL,
      computeAssignedIn: (month: string) => findValueIfKnown({ '2026-11': 9000, '2027-01': 2000 }, month) ?? 0,
      leftover: 0,
    };
    expect(buildTargetMonth({ rule: quarterly, setIn: '2020-01', month: '2027-01', funding }).need).toBe(3000);
    expect(buildTargetMonth({ rule: quarterly, setIn: '2020-01', month: '2027-02', funding })).toMatchObject({
      need: 3500,
      progress: { saved: 2000, steps: 3, step: 2 },
    });
  });

  it('spreads every few months, and stops once a one-off is past', () => {
    expect(
      buildTargetMonth({
        rule: rule({ unit: 'month', every: 3, dueDate: '2026-12-15', amount: 9000 }),
        setIn: '2020-01',
        month: '2027-01',
        funding: nothing,
      }).need,
    ).toBe(3000);
    expect(
      buildTargetMonth({
        rule: rule({ unit: 'week', every: 6, dueDate: '2026-12-15', amount: 9000 }),
        setIn: '2020-01',
        month: '2027-01',
        funding: nothing,
      }).need,
    ).toBe(9000);

    expect(
      buildTargetMonth({
        rule: rule({ unit: 'day', every: 40, dueDate: '2026-12-15', amount: 9000 }),
        setIn: '2020-01',
        month: '2027-01',
        funding: nothing,
      }),
    ).toEqual({
      need: 9000,
      funded: 0,
      dates: ['2027-01-24'],
      progress: { saved: 0, total: 9000, steps: 1, step: 1, due: 9000 },
    });
    const once = rule({ repeat: false, dueDate: '2027-02-10', amount: 9000 });
    expect(buildTargetMonth({ rule: once, setIn: '2026-12', month: '2026-12', funding: nothing }).need).toBe(3000);
    expect(buildTargetMonth({ rule: once, setIn: '2026-12', month: '2026-12', funding: nothing }).progress).toEqual({
      saved: 0,
      total: 9000,
      steps: 3,
      step: 1,
      due: 3000,
    });
    expect(buildTargetMonth({ rule: once, setIn: '2026-12', month: '2027-03', funding: nothing })).toEqual({
      need: 0,
      funded: 0,
      dates: [],
      progress: null,
    });
  });
});

const long = (fields: Partial<TargetRule>) => rule({ kind: 'custom', unit: 'month', every: 3, ...fields });

describe('shareDate', () => {
  it('is the day of the month the target is due, or the last day of a shorter month', () => {
    expect(shareDate(long({ dueDate: '2027-03-31' }), '2027-02')).toBe('2027-02-28');
    expect(shareDate(long({ dueDate: '2027-03-31' }), '2027-05')).toBe('2027-05-31');
    expect(shareDate(long({ dueDate: '2027-09-26', repeat: false }), '2026-12')).toBe('2026-12-26');

    expect(shareDate(long({ dueDate: '2027-01-10', unit: 'week', every: 6 }), '2027-01')).toBe('2027-01-10');
    expect(shareDate(long({ dueDate: '2027-01-10', unit: 'week', every: 6 }), '2027-02')).toBe('2027-02-21');
  });

  it('is nothing once a target that doesn’t repeat is past', () => {
    expect(shareDate(long({ dueDate: '2026-11-26', repeat: false }), '2026-12')).toBeNull();
  });
});

const yearly = (dueDate: string) => ({ ...rule({ kind: 'yearly', unit: 'year' }), dueDate });

describe('nextYearlyDate', () => {
  it('keeps the due date until its month is over, then moves on a year at a time', () => {
    expect(getNextYearlyDate(yearly('2027-04-01'), '2027-03')).toBe('2027-04-01');
    expect(getNextYearlyDate(yearly('2027-04-01'), '2027-04')).toBe('2027-04-01');
    expect(getNextYearlyDate(yearly('2027-04-01'), '2027-05')).toBe('2028-04-01');
    expect(getNextYearlyDate(yearly('2027-04-01'), '2029-05')).toBe('2030-04-01');

    expect(getNextYearlyDate(yearly('2029-04-01'), '2027-03')).toBe('2029-04-01');
  });

  it('uses the end of February in years without a 29th', () => {
    expect(getNextYearlyDate(yearly('2028-02-29'), '2028-03')).toBe('2029-02-28');
  });
});

describe('a custom target before it is first due', () => {
  const nothing = { ...ASKED_IN_FULL, computeAssignedIn: () => 0, leftover: 0 };

  it('saves for its first date, not one a repeat earlier', () => {
    const insurance = rule({ unit: 'year', dueDate: '2028-03-01', amount: 16_000 });

    const { need, progress } = buildTargetMonth({ rule: insurance, setIn: '2026-12', month: '2026-12', funding: nothing });
    expect(need).toBe(1000);
    expect(progress).toMatchObject({ step: 1, steps: 16, due: 1000 });

    expect(buildTargetMonth({ rule: insurance, setIn: '2026-12', month: '2028-04', funding: nothing }).progress).toMatchObject({
      step: 1,
      steps: 12,
    });
  });

  it('asks for nothing before a frequent one starts', () => {
    const weekly = rule({ dueDate: '2027-01-16' });
    expect(buildTargetMonth({ rule: weekly, setIn: '2026-12', month: '2026-12', funding: nothing })).toMatchObject({ need: 0, dates: [] });
    expect(buildTargetMonth({ rule: weekly, setIn: '2026-12', month: '2027-01', funding: nothing }).dates).toEqual([
      '2027-01-16',
      '2027-01-23',
      '2027-01-30',
    ]);
  });
});

const dueBy = (amount: number) =>
  buildTargetMonth({
    rule: rule({ unit: 'year', dueDate: '2027-02-01', amount }),
    setIn: '2026-12',
    month: '2026-12',
    funding: nothing,
  }).progress?.due;

describe('what’s due by now of a longer target', () => {
  it('is to the nearest penny', () => {
    expect([dueBy(1000), dueBy(1001)]).toEqual([333, 334]);
  });
});
