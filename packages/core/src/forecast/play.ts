import { autoBudget } from '../autobudget/index.ts';
import type { Minor } from '../money.ts';
import { MoneyAges, type Spent } from '../money-age.ts';
import { addDays, addMonths, monthOf, type IsoDate } from '../month.ts';
import { isShortTarget, shareDate } from '../targets.ts';
import { addToTotal, groupBy } from '../collections.ts';
import { INCOME_CATEGORY_ID, type BudgetCategoryLine } from '../types.ts';
import { ExpectedQueue } from './expected.ts';
import { ForecastLedger, blankLine, savingLine } from './ledger-lines.ts';
import { planUntil, type Planned } from './planned.ts';
import { PutAway } from './put-away.ts';
import { longHeld, pastDays, spentAhead, startingPutAway } from './set-aside.ts';
import { StandingBudget } from './standing-budget.ts';
import type { ForecastDay, ForecastEvent, ForecastInput } from './types.ts';

const paidDatesBySchedule = (matches: ForecastInput['matches']): Map<string, IsoDate[]> => {
  const settled = matches.flatMap(({ recurringId, date }) => (recurringId === null ? [] : [{ recurringId, date }]));
  const grouped = groupBy(settled, ({ recurringId }) => recurringId);
  return new Map([...grouped].map(([id, group]) => [id, group.map(({ date }) => date)]));
};

/** Plays the budget and what's expected forward, a day at a time; see `forecast` for the rules. */
class ForecastPlay {
  readonly ledger: ForecastLedger;
  /** What was set aside before today. */
  readonly saved: Minor;
  private readonly standing: StandingBudget;
  private readonly expected: ExpectedQueue;
  private readonly putAway: PutAway;
  private readonly ages: MoneyAges;
  private readonly paid: Map<string, IsoDate[]>;
  private readonly spentEarly: Map<string, Minor>;
  /** What this month's shares have been short so far. */
  private readonly missed = new Map<string, Minor>();

  constructor(
    private readonly input: ForecastInput,
    planned: readonly Planned[],
  ) {
    const { today, budget } = input;
    this.standing = new StandingBudget(budget);
    this.expected = new ExpectedQueue(planned);
    this.paid = paidDatesBySchedule(input.matches);
    const stillDueFrom: ConstructorParameters<typeof PutAway>[1] = (id, month) => this.expected.stillDueFrom(id, month);
    this.putAway = new PutAway(
      startingPutAway(budget, today, (id) => stillDueFrom(id, monthOf(today))),
      stillDueFrom,
    );
    this.ages = new MoneyAges(budget.assignments, input.budgeted ?? [], today);
    this.saved = this.putAway.total();
    this.spentEarly = spentAhead(budget, today);
    this.ledger = new ForecastLedger(input.opening - this.saved, () => this.putAway.total());
  }

  playUntil(to: IsoDate): void {
    const { today } = this.input;
    this.shareOut(today);
    for (let date = today; date <= to; date = addDays(date, 1)) {
      if (date.endsWith('-01')) this.missed.clear();
      for (let item = this.expected.takeDueOn(date); item; item = this.expected.takeDueOn(date)) this.settle(item);
      this.ledger.closeDay(date);
    }
  }

  private settle(item: Planned): void {
    if (item.kind === 'scheduled') this.settleScheduled(item);
    else if (item.kind === 'final') this.settleFinal(item);
    else if (item.kind === 'share') this.putAwayShare(item);
    else this.settleTarget(item);
  }

  /** Shares out Ready to Assign. Shares of longer targets whose day has gone are put away at once. */
  private shareOut(date: IsoDate): void {
    const { recurring } = this.input;
    const { assignments } = autoBudget({ budget: this.standing.budget, schedules: recurring, paid: this.paid, today: date });
    this.standing.assign(assignments);
    for (const { month, categoryId, amount } of assignments) this.ages.budget(categoryId, { month, date, amount });
    for (const line of this.standing.linesIn(monthOf(date)).values()) this.putAwayLate(date, line);
  }

  private putAwayLate(date: IsoDate, line: BudgetCategoryLine): void {
    const month = monthOf(date);
    const day = line.targetRule && !isShortTarget(line.targetRule) ? shareDate(line.targetRule, month) : null;
    const amount = this.putAway.stillToPutAway(line, month);
    if (amount === 0 || (amount > 0 && (day === null || day >= date))) return;
    const catchUp = Math.min(this.missed.get(line.id) ?? 0, Math.max(amount, 0));
    addToTotal(this.missed, line.id, -catchUp);
    if (catchUp > 0) this.ledger.makeUpShare(line.id, catchUp);
    const spent = this.takeOnHand(date, line.id, amount);
    this.putAway.add(line.id, amount);
    this.ledger.enter({ ...savingLine(date, line), amount: -amount, late: amount > 0, catchUp }, [spent]);
  }

  private settleScheduled(item: Planned): void {
    const { date, name, categoryId } = item;
    const recurringId = item.recurringId as string;
    this.paid.set(recurringId, [...(this.paid.get(recurringId) ?? []), item.expected]);
    const paidParts = item.parts.map((part) => this.payPart(date, part));
    const fromSetAside = paidParts.reduce((total, part) => total + part.held, 0);
    const short = paidParts.reduce((total, part) => total + part.short, 0);
    const amount = item.amount + fromSetAside;
    if (amount !== 0 || fromSetAside === 0) {
      const late = item.expected < date;
      this.ledger.enter(
        { ...blankLine, date, name, kind: 'scheduled', recurringId, categoryId, late, amount, fromSetAside, short },
        paidParts.flatMap((part) => part.spent),
      );
    }
    // Once the day's money is all in, it's shared out.
    if (item.amount > 0 && !this.expected.hasMoreMoneyInOn(date)) this.shareOut(date);
  }

  /** Pays one part of a scheduled payment, saying how much came from what's put away and how much there wasn't. */
  private payPart(date: IsoDate, { categoryId, amount }: Planned['parts'][number]): { held: Minor; short: Minor; spent: Spent[] } {
    if (amount >= 0 || categoryId === null) {
      this.standing.spend(date, categoryId ?? (amount > 0 ? INCOME_CATEGORY_ID : null), amount);
      return { held: 0, short: 0, spent: [] };
    }
    const line = this.standing.linesIn(monthOf(date)).get(categoryId);
    const available = this.standing.availableOn(date, categoryId);
    const held = this.putAway.neededFor(-amount, categoryId, available);
    const spent = this.takeOnHand(date, categoryId, -amount - held);
    this.putAway.take(categoryId, held);
    this.standing.spend(date, categoryId, amount);
    return { held, short: line ? Math.max(-amount - available, 0) : 0, spent: [spent] };
  }

  /** Spends what was put away for a longer target. The last share went first, on the same day. */
  private settleFinal(item: Planned): void {
    const categoryId = item.categoryId as string;
    const used = Math.min(this.putAway.in(categoryId), -item.amount);
    this.putAway.take(categoryId, used);
    this.standing.spend(item.date, categoryId, -used);
  }

  private putAwayShare(item: Planned): void {
    const { date } = item;
    const line = this.lineOf(item);
    const asked = line.target as Minor;
    const funded = Math.min(asked, Math.max(line.targetFunded, 0));
    const short = asked - funded;
    this.missed.set(line.id, short);
    const amount = this.putAway.stillToPutAway(line, monthOf(date));
    const spent = this.takeOnHand(date, line.id, amount);
    this.putAway.add(line.id, amount);
    if (amount === 0 && short <= 0) return;
    this.ledger.enter({ ...savingLine(date, line), amount: 0 - amount, target: 0 - asked, funded, short }, [spent]);
  }

  private settleTarget(item: Planned): void {
    const { date, name, amount: target } = item;
    const line = this.lineOf(item);
    const available = Math.max(line.available, 0);
    const funded = Math.min(-target, available);
    const missing = -target - funded;
    const alreadySpent = this.takeSpentEarly(date, line.id, missing);
    const fromSetAside = this.putAway.neededFor(funded, line.id, available);
    const amount = funded - fromSetAside;
    const spent = this.takeOnHand(date, line.id, amount);
    this.putAway.take(line.id, fromSetAside);
    this.standing.spend(date, line.id, -funded);
    const gap = { alreadySpent, fromSetAside, short: missing - alreadySpent };
    this.ledger.enter({ ...blankLine, date, name, kind: 'target', categoryId: line.id, amount: 0 - amount, target, funded, ...gap }, [
      spent,
    ]);
  }

  /** How much of what a target is missing had been spent before today, which only this month's can have been. */
  private takeSpentEarly(date: IsoDate, categoryId: string, missing: Minor): Minor {
    if (monthOf(date) !== monthOf(this.input.today)) return 0;
    const early = this.spentEarly.get(categoryId) as Minor;
    const alreadySpent = Math.min(missing, early);
    this.spentEarly.set(categoryId, early - alreadySpent);
    return alreadySpent;
  }

  /** Every category with a target is in the budget, in its group. */
  private lineOf({ date, categoryId }: Planned): BudgetCategoryLine {
    return this.standing.linesIn(monthOf(date)).get(categoryId as string) as BudgetCategoryLine;
  }

  /** Takes money that's on hand in a category, the oldest first, for a payment on a day. */
  private takeOnHand(date: IsoDate, categoryId: string, amount: Minor): Spent {
    const onHand = this.standing.availableOn(date, categoryId) - this.putAway.in(categoryId);
    return this.ages.spend(categoryId, date, amount, onHand);
  }
}

export interface PlayedForecast {
  events: ForecastEvent[];
  days: ForecastDay[];
  /** What was already set aside before today. */
  saved: Minor;
  /** What was on hand each day before today. */
  past: ForecastDay[];
}

/** The ledger from today to `to`, what's on hand each day, and what was already set aside before it. */
export function playForward(input: ForecastInput, to: IsoDate): PlayedForecast {
  const play = new ForecastPlay(input, planUntil(input, to));
  const past = pastDays(input, play.saved, longHeld(input.budget, addMonths(monthOf(input.today), -1)));
  play.playUntil(to);
  return { events: play.ledger.events, days: play.ledger.days, saved: play.saved, past };
}
