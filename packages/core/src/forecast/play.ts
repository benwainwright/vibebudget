import { required } from '#src/lookup.ts';
import { autoBudget } from '#src/autobudget/auto-budget.ts';
import type { Minor } from '#src/money.ts';
import { MoneyAges, type Spent } from '#src/money-age.ts';
import { addDays, addMonths, monthOf, type IsoDate, type Month } from '#src/month.ts';
import { isShortTarget, shareDate } from '#src/targets.ts';
import { addToTotal, groupBy } from '#src/collections.ts';
import { INCOME_CATEGORY_ID, type BudgetCategoryLine } from '#src/types.ts';
import { ExpectedQueue } from './expected.ts';
import { ForecastLedger, blankLine, savingLine } from './ledger-lines.ts';
import { planUntil, type Planned } from './planned.ts';
import { PutAway } from './put-away.ts';
import { longHeld, pastDays, spentAhead, startingPutAway } from './set-aside.ts';
import { StandingBudget } from './standing-budget.ts';
import type { ForecastDay, ForecastEvent, ForecastInput } from './types.ts';

const paidDatesBySchedule = (matches: ForecastInput['matches']): Map<string, IsoDate[]> => {
  const settled = matches.flatMap(({ recurringId, date }) =>
    recurringId === null ? [] : { recurringId, date },
  );
  const grouped = groupBy(settled, ({ recurringId }) => recurringId);
  return new Map([...grouped].map(([id, group]) => [id, group.map(({ date }) => date)]));
};

class ForecastPlay {
  public readonly ledger: ForecastLedger;
  public readonly saved: Minor;
  private readonly standing: StandingBudget;
  private readonly expected: ExpectedQueue;
  private readonly putAway: PutAway;
  private readonly ages: MoneyAges;
  private readonly paid: Map<string, IsoDate[]>;
  private readonly spentEarly: Map<string, Minor>;
  private readonly givenUpAlready = new Map<string, Minor>();
  private readonly missed = new Map<string, Minor>();

  public constructor(
    private readonly input: ForecastInput,
    planned: readonly Planned[],
  ) {
    const { today, budget } = input;
    this.standing = new StandingBudget(budget);
    this.expected = new ExpectedQueue(planned);
    this.paid = paidDatesBySchedule(input.matches);
    const stillDueFrom: ConstructorParameters<typeof PutAway>[1] = (id, month) =>
      this.expected.stillDueFrom(id, month);
    this.putAway = new PutAway(
      startingPutAway({ budget, today, stillDue: (id) => stillDueFrom(id, monthOf(today)) }),
      stillDueFrom,
    );
    this.ages = new MoneyAges({
      assignments: budget.assignments,
      budgeted: input.budgeted ?? [],
      today,
    });
    this.saved = this.putAway.total();
    this.spentEarly = spentAhead(budget, today);
    this.ledger = new ForecastLedger(input.opening - this.saved, () => this.putAway.total());
  }

  public playUntil(to: IsoDate): void {
    const { today } = this.input;
    this.shareOut(today);
    for (let date = today; date <= to; date = addDays(date, 1)) {
      if (date.endsWith('-01')) {
        this.missed.clear();
        this.shareOutNewMonth(date);
      }
      for (let item = this.expected.takeDueOn(date); item; item = this.expected.takeDueOn(date)) {
        this.settle(item);
      }
      this.ledger.closeDay(date);
    }
  }

  private shareOutNewMonth(date: IsoDate): void {
    if (date > this.input.today) {
      this.shareOut(date);
    }
  }

  private settle(item: Planned): void {
    switch (item.kind) {
      case 'scheduled': {
        this.settleScheduled(item);
        break;
      }
      case 'final': {
        this.settleFinal(item);
        break;
      }
      case 'share': {
        this.putAwayShare(item);
        break;
      }
      case 'target': {
        this.settleTarget(item);
      }
    }
  }

  private shareOut(date: IsoDate): void {
    const { recurring } = this.input;
    const { assignments } = autoBudget({
      budget: this.standing.budget,
      schedules: recurring,
      paid: this.paid,
      today: date,
    });
    this.standing.assign(assignments);
    for (const { month, categoryId, amount } of assignments) {
      this.ages.budget(categoryId, { month, date, amount });
    }
    const lines = this.standing.linesIn(monthOf(date));
    for (const line of lines.values()) {
      this.putAwayLate(date, line);
    }
  }

  private putAwayLate(date: IsoDate, line: BudgetCategoryLine): void {
    const month = monthOf(date);
    const day =
      line.targetRule && !isShortTarget(line.targetRule) ? shareDate(line.targetRule, month) : null;
    const amount = this.putAway.stillToPutAway(line, month);
    if (amount === 0 || (amount > 0 && (day === null || day >= date))) {
      return;
    }
    const catchUp = Math.min(this.missed.get(line.id) ?? 0, Math.max(amount, 0));
    addToTotal({ totals: this.missed, key: line.id, amount: -catchUp });
    if (catchUp > 0) {
      this.ledger.makeUpShare({ categoryId: line.id, amount: catchUp, date });
    }
    const spent = this.takeOnHand({ date, categoryId: line.id, amount });
    this.putAway.add(line.id, amount);
    this.ledger.enter({ ...savingLine(date, line), amount: -amount, late: amount > 0, catchUp }, [
      spent,
    ]);
  }

  private settleScheduled(item: Planned): void {
    const { date, name, categoryId } = item;
    const recurringId = required(item.recurringId);
    this.paid.set(recurringId, [...(this.paid.get(recurringId) ?? []), item.expected]);
    const paidParts = item.parts.map((part) => this.payPart(date, part));
    const fromSetAside = paidParts.reduce((total, part) => total + part.held, 0);
    const short = paidParts.reduce((total, part) => total + part.short, 0);
    const amount = item.amount + fromSetAside;
    if (amount !== 0 || fromSetAside === 0) {
      const isLate = item.expected < date;
      this.ledger.enter(
        {
          ...blankLine,
          date,
          name,
          kind: 'scheduled',
          recurringId,
          categoryId,
          late: isLate,
          amount,
          fromSetAside,
          short,
        },
        paidParts.flatMap((part) => part.spent),
      );
    }

    if (item.amount > 0 && !this.expected.hasMoreMoneyInOn(date)) {
      this.shareOut(date);
    }
  }

  private payPart(
    date: IsoDate,
    { categoryId, amount }: Planned['parts'][number],
  ): { held: Minor; short: Minor; spent: Spent[] } {
    if (categoryId === null || amount >= 0) {
      this.standing.spend({
        date,
        categoryId: categoryId ?? (amount > 0 ? INCOME_CATEGORY_ID : null),
        amount,
      });
      return { held: 0, short: 0, spent: [] };
    }
    const line = this.standing.linesIn(monthOf(date)).get(categoryId);
    const available = this.standing.availableOn(date, categoryId);
    const held = this.putAway.neededFor({ amount: -amount, categoryId, available });
    const spent = this.takeOnHand({ date, categoryId, amount: -amount - held });
    this.putAway.take(categoryId, held);
    this.standing.spend({ date, categoryId, amount });
    return { held, short: line ? Math.max(-amount - available, 0) : 0, spent: [spent] };
  }

  private settleFinal(item: Planned): void {
    const categoryId = required(item.categoryId);
    const used = Math.min(this.putAway.in(categoryId), -item.amount);
    this.putAway.take(categoryId, used);
    this.standing.spend({ date: item.date, categoryId, amount: -used });
  }

  private putAwayShare(item: Planned): void {
    const { date } = item;
    const line = this.lineOf(item);
    const asked = required(line.target);
    const funded = Math.min(asked, Math.max(line.targetFunded, 0));
    const short = asked - funded;
    this.missed.set(line.id, short);
    const amount = this.putAway.stillToPutAway(line, monthOf(date));
    const spent = this.takeOnHand({ date, categoryId: line.id, amount });
    this.putAway.add(line.id, amount);
    if (amount === 0 && short <= 0) {
      return;
    }
    this.ledger.enter(
      { ...savingLine(date, line), amount: 0 - amount, target: 0 - asked, funded, short },
      [spent],
    );
  }

  private settleTarget(item: Planned): void {
    const { date, name } = item;
    const line = this.lineOf(item);
    const available = Math.max(line.available, 0);
    const funded = Math.min(-item.amount, available);
    const givenUp = this.takeGivenUp(line, {
      month: monthOf(date),
      missing: -item.amount - funded,
    });
    const target = item.amount + givenUp;
    const missing = -target - funded;
    const alreadySpent = this.takeSpentEarly({ date, categoryId: line.id, missing });
    const fromSetAside = this.putAway.neededFor({ amount: funded, categoryId: line.id, available });
    const amount = funded - fromSetAside;
    const spent = this.takeOnHand({ date, categoryId: line.id, amount });
    this.putAway.take(line.id, fromSetAside);
    this.standing.spend({ date, categoryId: line.id, amount: -funded });
    const gap = { alreadySpent, fromSetAside, short: missing - alreadySpent };
    this.ledger.enter(
      {
        ...blankLine,
        date,
        name,
        kind: 'target',
        categoryId: line.id,
        amount: 0 - amount,
        target,
        funded,
        ...gap,
      },
      [spent],
    );
  }

  private takeGivenUp(
    { id, targetGivenUp = 0 }: BudgetCategoryLine,
    { month, missing }: { month: Month; missing: Minor },
  ): Minor {
    const key = `${month}|${id}`;
    const already = this.givenUpAlready.get(key) ?? 0;
    const givenUp = Math.min(missing, targetGivenUp - already);
    this.givenUpAlready.set(key, already + givenUp);
    return givenUp;
  }

  private takeSpentEarly({
    date,
    categoryId,
    missing,
  }: {
    date: IsoDate;
    categoryId: string;
    missing: Minor;
  }): Minor {
    if (monthOf(date) !== monthOf(this.input.today)) {
      return 0;
    }
    const early = required(this.spentEarly.get(categoryId));
    const alreadySpent = Math.min(missing, early);
    this.spentEarly.set(categoryId, early - alreadySpent);
    return alreadySpent;
  }

  private lineOf({ date, categoryId }: Planned): BudgetCategoryLine {
    return required(this.standing.linesIn(monthOf(date)).get(required(categoryId)));
  }

  private takeOnHand({
    date,
    categoryId,
    amount,
  }: {
    date: IsoDate;
    categoryId: string;
    amount: Minor;
  }): Spent {
    const onHand = this.standing.availableOn(date, categoryId) - this.putAway.in(categoryId);
    return this.ages.spend({ categoryId, date, amount, onHand });
  }
}

export interface PlayedForecast {
  events: ForecastEvent[];
  days: ForecastDay[];
  saved: Minor;
  past: ForecastDay[];
}

export function playForward(input: ForecastInput, to: IsoDate): PlayedForecast {
  const play = new ForecastPlay(input, planUntil(input, to));
  const lastMonth = addMonths(monthOf(input.today), -1);
  const past = pastDays({
    forecastInput: input,
    saved: play.saved,
    savedLastMonth: longHeld(input.budget, lastMonth),
  });
  play.playUntil(to);
  return { events: play.ledger.events, days: play.ledger.days, saved: play.saved, past };
}
