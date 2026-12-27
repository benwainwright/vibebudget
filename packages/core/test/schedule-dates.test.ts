import { describe, expect, it } from 'vitest';
import {
  addDays,
  addPeriod,
  type Frequency,
  isPaid,
  nextDue,
  occurrences,
  recurringSchema,
  stepDate,
  toleranceDays,
  updateRecurringSchema,
} from '#src/index.ts';

const isValid = (frequency: string) =>
  recurringSchema.safeParse({
    name: 'Gym',
    query: 'payee = a',
    anchorDate: '2026-12-11',
    frequency,
  }).success;

describe('schedules', () => {
  it('lists the dates a schedule falls on, keeping month ends steady', () => {
    const monthly = { frequency: 'monthly' as const, anchorDate: '2026-01-31' };
    expect(occurrences({ schedule: monthly, from: '2026-02-01', to: '2026-05-31' })).toEqual([
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ]);

    expect(occurrences({ schedule: monthly, from: '2033-06-01', to: '2033-07-31' })).toEqual([
      '2033-06-30',
      '2033-07-31',
    ]);
    expect(occurrences({ schedule: monthly, from: '2025-11-01', to: '2025-11-30' })).toEqual([
      '2025-11-30',
    ]);
    expect(
      occurrences({
        schedule: { frequency: 'weekly', anchorDate: '2026-12-01' },
        from: '2026-12-01',
        to: '2026-12-20',
      }),
    ).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']);
    expect(
      occurrences({
        schedule: { frequency: 'yearly', anchorDate: '2024-02-29' },
        from: '2027-01-01',
        to: '2028-12-31',
      }),
    ).toEqual(['2027-02-28', '2028-02-29']);
    expect(
      occurrences({
        schedule: { frequency: 'once', anchorDate: '2026-12-10' },
        from: '2026-12-01',
        to: '2026-12-31',
      }),
    ).toEqual(['2026-12-10']);
    expect(
      occurrences({
        schedule: { frequency: 'once', anchorDate: '2027-01-10' },
        from: '2026-12-01',
        to: '2026-12-31',
      }),
    ).toEqual([]);
    expect(
      occurrences({
        schedule: { frequency: 'monthly', anchorDate: null },
        from: '2026-12-01',
        to: '2026-12-31',
      }),
    ).toEqual([]);
    expect(stepDate({ date: '2026-12-31', frequency: 'quarterly', count: -1 })).toBe('2026-09-30');
  });

  it('counts a payment as paid when one lands near its due date', () => {
    expect(
      isPaid({ schedule: { frequency: 'monthly' }, due: '2026-12-01', paid: ['2026-12-05'] }),
    ).toBe(true);
    expect(
      isPaid({ schedule: { frequency: 'monthly' }, due: '2026-12-01', paid: ['2026-11-24'] }),
    ).toBe(true);
    expect(
      isPaid({
        schedule: { frequency: 'monthly' },
        due: '2026-12-01',
        paid: ['2026-11-01', '2026-12-09'],
      }),
    ).toBe(false);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('works out when the next payment is due', () => {
    expect(nextDue({ frequency: 'once', anchorDate: '2026-12-10' }, null)).toBe('2026-12-10');
    expect(nextDue({ frequency: 'once', anchorDate: '2026-12-10' }, '2026-12-11')).toBeNull();
    expect(nextDue({ frequency: 'monthly', anchorDate: null }, null)).toBeNull();
    expect(nextDue({ frequency: 'monthly', anchorDate: null }, '2026-12-03')).toBe('2027-01-03');
    expect(nextDue({ frequency: 'monthly', anchorDate: '2026-10-01' }, null)).toBe('2026-10-01');

    expect(nextDue({ frequency: 'monthly', anchorDate: '2026-10-01' }, '2026-12-03')).toBe(
      '2027-01-01',
    );
  });

  it('follows on from a next payment that isn’t one period after the first', () => {
    const late = {
      frequency: 'monthly' as const,
      anchorDate: '2026-11-20',
      nextDate: '2026-12-15',
    };
    expect(occurrences({ schedule: late, from: '2026-11-01', to: '2027-02-28' })).toEqual([
      '2026-11-20',
      '2026-12-15',
      '2027-01-15',
      '2027-02-15',
    ]);
    expect(occurrences({ schedule: late, from: '2027-01-01', to: '2027-01-31' })).toEqual([
      '2027-01-15',
    ]);
    expect(nextDue(late, '2026-11-20')).toBe('2026-12-15');
    expect(nextDue(late, null)).toBe('2026-11-20');

    expect(
      occurrences({
        schedule: { ...late, nextDate: '2026-11-01' },
        from: '2026-11-01',
        to: '2026-12-31',
      }),
    ).toEqual(['2026-11-20', '2026-12-20']);
    const base = { name: 'Rent', frequency: 'monthly', query: 'account = a' };
    expect(
      recurringSchema.safeParse({ ...base, anchorDate: '2026-11-20', nextDate: '2026-12-15' })
        .success,
    ).toBe(true);
    expect(
      recurringSchema.safeParse({ ...base, anchorDate: '2026-11-20', nextDate: '2026-11-10' })
        .success,
    ).toBe(false);
    expect(recurringSchema.safeParse({ ...base, nextDate: '2026-12-15' }).success).toBe(false);
  });

  it('needs a date', () => {
    const base = { name: 'Car tax', query: 'account = a' };
    expect(recurringSchema.safeParse({ ...base, frequency: 'once' }).success).toBe(false);
    expect(
      recurringSchema.parse({
        ...base,
        frequency: 'once',
        anchorDate: '2027-03-01',
        amount: -19_000,
        isSalary: false,
      }),
    ).toMatchObject({
      anchorDate: '2027-03-01',
      amount: -19_000,
    });
    for (const anchorDate of [undefined, null]) {
      const { error } = recurringSchema.safeParse({ ...base, frequency: 'monthly', anchorDate });
      expect(error?.issues.map((issue) => issue.message)).toEqual([
        'Choose a date, or the budget and forecast will leave it out',
      ]);
    }
    expect(
      recurringSchema.safeParse({ ...base, frequency: 'monthly', anchorDate: 'soon' }).success,
    ).toBe(false);
    expect(updateRecurringSchema.safeParse({ anchorDate: null }).success).toBe(false);
    expect(updateRecurringSchema.safeParse({ frequency: 'once' }).success).toBe(false);
    expect(updateRecurringSchema.safeParse({ name: 'x' }).success).toBe(true);
  });
});

describe('addPeriod', () => {
  it('steps by weeks, months, quarters and years, clamping month ends', () => {
    expect(addPeriod('2026-12-28', 'weekly')).toBe('2027-01-04');
    expect(addPeriod('2026-12-28', 'fortnightly')).toBe('2027-01-11');
    expect(addPeriod('2027-01-31', 'monthly')).toBe('2027-02-28');
    expect(addPeriod('2026-12-15', 'monthly')).toBe('2027-01-15');
    expect(addPeriod('2026-11-30', 'quarterly')).toBe('2027-02-28');
    expect(addPeriod('2028-02-29', 'yearly')).toBe('2029-02-28');
  });
});

describe('custom repeats', () => {
  it('repeats every so many days, weeks, months or years', () => {
    expect(addPeriod('2026-12-11', 'every 4 weeks')).toBe('2027-01-08');
    expect(addPeriod('2026-12-11', 'every 10 days')).toBe('2026-12-21');
    expect(addPeriod('2026-12-31', 'every 2 months')).toBe('2027-02-28');
    expect(addPeriod('2026-12-11', 'every 2 years')).toBe('2028-12-11');

    expect(
      occurrences({
        schedule: { frequency: 'every 4 weeks', anchorDate: '2026-12-11' },
        from: '2027-04-01',
        to: '2027-04-30',
      }),
    ).toEqual(['2027-04-02', '2027-04-30']);
  });

  it('finds the next payment however far off it is', () => {
    expect(nextDue({ frequency: 'every 4 weeks', anchorDate: '2026-12-11' }, '2026-12-11')).toBe(
      '2027-01-08',
    );
    expect(nextDue({ frequency: 'every 3 years', anchorDate: '2026-12-11' }, '2026-12-11')).toBe(
      '2029-12-11',
    );
  });

  it('never lets one payment count as two', () => {
    const named = ['once', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'] as const;
    expect(named.map((frequency) => toleranceDays(frequency))).toEqual([7, 3, 5, 7, 14, 14]);
    const days = [1, 2, 3, 6, 13, 27, 28, 83, 84];
    expect(days.map((count) => toleranceDays(`every ${String(count)} days` as Frequency))).toEqual([
      0, 0, 1, 2, 5, 5, 7, 7, 14,
    ]);
  });

  it('takes only whole repeats up to the most allowed', () => {
    expect(
      ['every 1 days', 'every 4 weeks', 'every 365 days', 'monthly'].map((frequency) =>
        isValid(frequency),
      ),
    ).toEqual([true, true, true, true]);
    const wrong = [
      'every 0 weeks',
      'every 366 days',
      'every 1.5 months',
      'every 4 hours',
      'every -1 days',
      'often',
    ];
    expect(wrong.map((frequency) => isValid(frequency))).toEqual(wrong.map(() => false));
  });
});
