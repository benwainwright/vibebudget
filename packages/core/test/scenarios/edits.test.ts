import { describe, expect, it } from 'vitest';
import {
  EMPTY_OVERLAY,
  type RecurringTransaction,
  removePayment,
  removeScenarioTarget,
  restoreSchedule,
  savePayment,
  type ScenarioOverlay,
  scenarioTargetIn,
  setScenarioSnooze,
  setScenarioTarget,
  stopSchedule,
} from '#src/index.ts';
import { budget, overlay, pay, payment, rent, schedule, target } from '#test/support/scenarios.ts';

const from = (layer: ScenarioOverlay) => layer.stopped.map((stop) => stop.from);

const stopsFrom = ({
  replaces,
  date,
  month,
}: {
  replaces: RecurringTransaction;
  date: string;
  month: string | null;
}) =>
  savePayment({
    overlay: EMPTY_OVERLAY,
    payment: payment({ date, recurringId: replaces.id }),
    replaces,
    month,
  }).stopped[0]?.from;

describe('changing a scenario', () => {
  it('sets, finds and takes back targets', () => {
    const february = target({});
    const april = target({ month: '2027-04', until: '2027-04', amount: 1 });
    const layer = setScenarioTarget(setScenarioTarget(EMPTY_OVERLAY, april), february);
    expect(layer.targets).toEqual([february, april]);
    expect(scenarioTargetIn({ overlay: layer, categoryId: 'food', month: '2027-01' })).toBeNull();
    expect(
      ['2027-03', '2027-04', '2027-05'].map((month) =>
        scenarioTargetIn({ overlay: layer, categoryId: 'food', month }),
      ),
    ).toEqual([february, april, february]);
    expect(
      setScenarioTarget(layer, target({ amount: 2 })).targets.map((each) => each.amount),
    ).toEqual([2, 1]);
    expect(setScenarioTarget(layer, target({ categoryId: 'car' })).targets).toHaveLength(3);
    expect(removeScenarioTarget(layer, february).targets).toEqual([april]);
  });

  it('keeps a snooze only while it differs from the budget', () => {
    const woken = setScenarioSnooze({
      overlay: EMPTY_OVERLAY,
      budget,
      categoryId: 'food',
      month: '2027-03',
      snoozed: false,
    });
    expect(woken.snoozes).toEqual([{ categoryId: 'food', month: '2027-03', snoozed: false }]);
    const both = setScenarioSnooze({
      overlay: woken,
      budget,
      categoryId: 'food',
      month: '2027-04',
      snoozed: true,
    });
    expect(both.snoozes).toHaveLength(2);
    expect(
      setScenarioSnooze({
        overlay: both,
        budget,
        categoryId: 'food',
        month: '2027-03',
        snoozed: true,
      }).snoozes,
    ).toEqual([{ categoryId: 'food', month: '2027-04', snoozed: true }]);
  });

  it('stops schedules and puts them back', () => {
    expect(
      from(stopSchedule({ overlay: EMPTY_OVERLAY, schedule: rent, month: '2027-03' })),
    ).toEqual(['2027-03-01']);
    expect(from(stopSchedule({ overlay: EMPTY_OVERLAY, schedule: rent, month: null }))).toEqual([
      '2000-01-01',
    ]);
    expect(
      from(
        stopSchedule({
          overlay: EMPTY_OVERLAY,
          schedule: { id: 'x', frequency: 'once' },
          month: '2027-03',
        }),
      ),
    ).toEqual(['2000-01-01']);
    const other = payment({ id: 'other' });
    const changed = savePayment({
      overlay: overlay({ payments: [other] }),
      payment: payment({ recurringId: 'Rent' }),
      replaces: rent,
      month: '2027-02',
    });
    expect(stopSchedule({ overlay: changed, schedule: rent, month: '2027-05' })).toEqual({
      ...EMPTY_OVERLAY,
      payments: [other],
      stopped: [{ recurringId: 'Rent', from: '2027-05-01' }],
    });
    expect(restoreSchedule(changed, 'Rent')).toEqual(overlay({ payments: [other] }));
  });

  it('adds, changes and removes payments', () => {
    const one = payment({});
    const two = payment({ id: 'p2' });
    const both = savePayment({
      overlay: savePayment({ overlay: EMPTY_OVERLAY, payment: one, replaces: null, month: null }),
      payment: two,
      replaces: null,
      month: null,
    });
    const more = { ...one, amount: -1 };
    expect(
      savePayment({ overlay: both, payment: more, replaces: null, month: null }).payments,
    ).toEqual([more, two]);
    expect(removePayment(both, 'p1').payments).toEqual([two]);
  });

  it('stops a schedule where its stand-in takes over', () => {
    expect(stopsFrom({ replaces: pay, date: '2027-04-28', month: null })).toBe('2027-04-01');

    expect(stopsFrom({ replaces: rent, date: '2027-04-03', month: '2027-03' })).toBe('2027-03-01');
    expect(stopsFrom({ replaces: rent, date: '2027-04-03', month: '2027-05' })).toBe('2027-04-01');
    const weekly = schedule({ id: 'w', frequency: 'weekly', anchorDate: '2027-01-01' });
    expect(stopsFrom({ replaces: weekly, date: '2027-04-14', month: null })).toBe('2027-04-11');
    expect(
      stopsFrom({
        replaces: schedule({ id: 'o', frequency: 'once', anchorDate: '2027-01-01' }),
        date: '2027-04-14',
        month: null,
      }),
    ).toBe('2000-01-01');
  });
});
