import { addDays, addMonths, currentMonth, type ScheduledPayment } from '@budget/core';
import { describe, expect, it } from 'vitest';
import {
  assignByHandInBudget,
  assignEach,
  assignInBudget,
  moveInBudget,
} from '#src/budget/assign-in-budget.ts';
import { withNothingGivenUp } from '#src/budget/given-up-in-budget.ts';
import {
  availableReset,
  chosenAvailableReset,
  chosenOverfundedReset,
} from '#src/budget/reset-changes.ts';
import { partlyFundedBy } from '#src/budget/shown-groups.ts';
import { snoozeInBudget } from '#src/budget/snooze-in-budget.ts';
import { resetTargetInBudget, targetInBudget } from '#src/budget/target-in-budget.ts';
import { searchGroups } from '#src/budget/budget-groups.ts';
import { billRisk, billsLeft } from '#src/budget/bill-risk.ts';
import { budgetOf, line, lineIn, MONTHLY } from '#test/support/budget-lines.ts';

const MONTH = currentMonth();

const bill = (amount: number): ScheduledPayment => ({
  recurringId: 'bill',
  name: 'Bill',
  date: `${MONTH}-15`,
  amount: -amount,
  status: 'due',
});

const shown = (month = MONTH) =>
  budgetOf(month, {
    Bills: [
      line('rent', {
        assigned: 500,
        available: 300,
        activity: -200,
        target: 1000,
        targetRule: MONTHLY,
        targetFunded: 500,
        surplus: -500,
      }),
      line('power', { assigned: 200, available: 200, scheduled: [bill(600)], billsShort: 400 }),
    ],
    Fun: [
      line('games', {
        assigned: 50,
        available: 40,
        targetGivenUp: 300,
        target: 700,
        targetRule: MONTHLY,
        targetFunded: 50,
      }),
    ],
  });

const givePower = (month: string) =>
  lineIn(assignInBudget({ budget: shown(month), categoryId: 'power', amount: 300 }), 'power');

describe('showing money assigned before it’s saved', () => {
  it('moves it from Ready to Assign to the category, its group and the totals', () => {
    const before = shown();
    const after = assignInBudget({ budget: before, categoryId: 'rent', amount: 800 });
    expect(after).toMatchObject({
      readyToAssign: 9700,
      assigned: before.assigned + 300,
      available: before.available + 300,
    });
    expect(after.groups[0]).toMatchObject({ assigned: 1000, available: 800 });
    expect(lineIn(after, 'rent')).toMatchObject({
      assigned: 800,
      available: 600,
      targetFunded: 800,
      surplus: -200,
    });
    expect(lineIn(after, 'power')).toBe(lineIn(before, 'power'));
    expect(after.groups[1]).toBe(before.groups[1]);
  });

  it('works out what’s short for bills again, except in a month that’s over', () => {
    expect(givePower(MONTH)).toMatchObject({ available: 300, billsShort: 300, targetFunded: 0 });
    expect(givePower(MONTH)).not.toHaveProperty('surplus');
    expect(givePower(addMonths(MONTH, -1))).toHaveProperty('billsShort', 0);
  });

  it('leaves the budget alone when the category isn’t in it', () => {
    const budget = shown();
    expect(assignInBudget({ budget, categoryId: 'gone', amount: 1 })).toBe(budget);
  });

  it('asks again for money that was given up as it’s put back', () => {
    const after = assignByHandInBudget({ budget: shown(), categoryId: 'games', amount: 150 });
    expect(lineIn(after, 'games')).toMatchObject({
      assigned: 150,
      targetGivenUp: 200,
      target: 800,
    });
    const less = assignByHandInBudget({ budget: shown(), categoryId: 'games', amount: 20 });
    expect(lineIn(less, 'games')).toMatchObject({ assigned: 20, targetGivenUp: 300, target: 700 });
  });
});

describe('showing money moved before it’s saved', () => {
  it('takes it from one and gives it to the other, on top of what each had', () => {
    const before = shown();
    const after = moveInBudget(before, {
      fromCategoryId: 'rent',
      toCategoryId: 'power',
      amount: 100,
    });
    expect(after).toMatchObject({
      readyToAssign: 10_000,
      assigned: before.assigned,
      available: before.available,
    });
    expect(lineIn(after, 'rent')).toMatchObject({
      assigned: 400,
      available: 200,
      targetGivenUp: 100,
      target: 900,
    });
    expect(lineIn(after, 'power')).toMatchObject({ assigned: 300, available: 300 });
  });

  it('from Ready to Assign only adds to the category', () => {
    const after = moveInBudget(shown(), {
      fromCategoryId: 'income',
      toCategoryId: 'power',
      amount: 100,
    });
    expect(after.readyToAssign).toBe(9900);
    expect(lineIn(after, 'power')).toHaveProperty('assigned', 300);
  });
});

describe('showing a reset before it’s saved', () => {
  it('leaves nothing available', () => {
    const after = availableReset(MONTH).show(shown());
    expect(lineIn(after, 'rent')).toMatchObject({ assigned: 200, available: 0 });
    expect(lineIn(after, 'games')).toMatchObject({ assigned: 10, available: 0 });
    expect(after).toMatchObject({ available: 0, readyToAssign: 10_540 });
  });

  it('changes only the categories chosen', () => {
    const after = chosenAvailableReset(MONTH).show(shown(), ['rent']);
    expect(lineIn(after, 'rent')).toHaveProperty('available', 0);
    expect(lineIn(after, 'power')).toHaveProperty('available', 200);
    const budget = budgetOf(MONTH, {
      Bills: [
        line('rent', { assigned: 500, surplus: 120 }),
        line('power', { assigned: 200, surplus: 50 }),
        line('gym', { assigned: 5 }),
      ],
    });
    const trimmed = chosenOverfundedReset(MONTH).show(budget, ['rent', 'gym']);
    expect(trimmed.groups[0]?.categories.map(({ assigned }) => assigned)).toEqual([380, 200, 5]);
  });

  it('asks for everything given up again', () => {
    const after = withNothingGivenUp(assignEach(shown(), () => 0));
    expect(after).toMatchObject({ assigned: 0, readyToAssign: 10_750 });
    expect(lineIn(after, 'games')).toMatchObject({ targetGivenUp: 0, target: 1000 });
  });
});

describe('showing a target before it’s saved', () => {
  const rule = { ...MONTHLY, amount: 900 };

  it('changes that category’s alone, and remembers what it was', () => {
    const before = shown();
    const after = targetInBudget({ budget: before, categoryId: 'rent', rule });
    expect(lineIn(after, 'rent')).toMatchObject({
      target: 900,
      targetRule: rule,
      targetGivenUp: 0,
      targetSetHere: true,
      targetBefore: MONTHLY,
    });
    expect(lineIn(after, 'games')).toBe(lineIn(before, 'games'));
    const again = targetInBudget({ budget: after, categoryId: 'rent', rule: null });
    expect(lineIn(again, 'rent')).toMatchObject({
      target: null,
      targetRule: null,
      targetBefore: MONTHLY,
    });
  });

  it('puts back what it was', () => {
    const before = shown();
    const changed = targetInBudget({ budget: before, categoryId: 'rent', rule });
    const after = resetTargetInBudget({ budget: changed, categoryId: 'rent', before: MONTHLY });
    expect(lineIn(after, 'rent')).toMatchObject({
      target: 1000,
      targetRule: MONTHLY,
      targetSetHere: false,
      targetBefore: null,
    });
    expect(lineIn(after, 'games')).toBe(lineIn(before, 'games'));
  });

  it('snoozes that category’s alone', () => {
    const after = snoozeInBudget({ budget: shown(), categoryId: 'rent', snoozed: true });
    expect(
      after.groups.flatMap(({ categories }) =>
        categories.map(({ targetSnoozed }) => targetSnoozed),
      ),
    ).toEqual([true, false, false]);
  });
});

describe('what a category still needs', () => {
  it('counts bills only until the month is over', () => {
    const power = line('power', { available: 200, scheduled: [bill(600)] });
    expect(partlyFundedBy(power, MONTH)).toBe(400);
    expect(partlyFundedBy(power, addMonths(MONTH, -1))).toBe(0);
    expect(partlyFundedBy({ ...power, available: 0 }, MONTH)).toBe(0);
    expect(partlyFundedBy({ ...power, target: 1000, targetFunded: 100 }, MONTH)).toBe(900);
  });

  it('is what’s left once its bills are paid', () => {
    const payments = [bill(300), { ...bill(200), date: addDays(`${MONTH}-15`, 1) }];
    const due = { needed: 500, payments } as unknown as NonNullable<
      Parameters<typeof billsLeft>[1]
    >;
    expect(billsLeft(700, due)).toEqual({
      needed: 500,
      spare: 200,
      short: -200,
      atRisk: undefined,
    });
    expect(billsLeft(400, due)).toEqual({
      needed: 500,
      spare: -100,
      short: 100,
      atRisk: payments[1],
    });
    expect(billsLeft(-50, due)).toMatchObject({ spare: -550, short: 500, atRisk: payments[0] });
    expect(billRisk({ available: 700, taking: 250, due })).toMatchObject({ spare: 200, short: 50 });
  });
});

describe('searching the budget', () => {
  it('finds categories, or a whole group, however they’re typed', () => {
    const { groups } = shown();
    const found = (search: string) =>
      searchGroups(groups, search).map(({ id, categories }) => [
        id,
        categories.map((category) => category.id),
      ]);
    expect(found(' POWER ')).toEqual([['Bills', ['power']]]);
    expect(found('bills')).toEqual([['Bills', ['rent', 'power']]]);
    expect(found('nothing')).toEqual([]);
  });
});
