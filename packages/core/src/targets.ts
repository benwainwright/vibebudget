import { addDays } from './matching.ts';
import type { Minor } from './money.ts';
import { addMonths, lastDayOf, monthOf, monthRange, type IsoDate, type Month } from './month.ts';

/** How the target is set up on the page. Weekly, monthly and yearly are custom targets with a fixed repeat. */
export const TARGET_KINDS = ['weekly', 'monthly', 'yearly', 'custom'] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

/**
 * add: set aside another `amount` each time, whatever is left over.
 * refill: top the category up to `amount` each time, counting what's left over.
 */
export const TARGET_MODES = ['add', 'refill'] as const;
export type TargetMode = (typeof TARGET_MODES)[number];

export const TARGET_UNITS = ['day', 'week', 'month', 'year'] as const;
export type TargetUnit = (typeof TARGET_UNITS)[number];

/** What a target asks for, without who it's for or from when. */
export interface TargetRule {
  kind: TargetKind;
  mode: TargetMode;
  amount: Minor;
  /**
   * When it's due: the first date of a repeating target (any one of them for
   * weekly, monthly and yearly), or the only one. Null for a monthly target
   * due on the last day of the month.
   */
  dueDate: IsoDate | null;
  repeat: boolean;
  /** Repeats every `every` `unit`s. */
  every: number;
  unit: TargetUnit;
}

/** A monthly target due at the end of the month: what targets were before they had kinds. */
export const LAST_DAY_ANCHOR: IsoDate = '2000-01-31';

/** A saved target's rule, filling in what targets made before kinds leave out. */
export function ruleOf(target: Partial<Omit<TargetRule, 'amount'>> & { amount: Minor }): TargetRule {
  return {
    kind: target.kind ?? 'monthly',
    mode: target.mode ?? 'refill',
    amount: target.amount,
    dueDate: target.dueDate ?? null,
    repeat: target.repeat ?? true,
    every: target.every ?? 1,
    unit: target.unit ?? 'month',
  };
}

/**
 * The dates a target is due on from `from` to `to`, inclusive, counted from
 * its due date. A custom one is first due then; the others' dates go back
 * before it too, as theirs is only one of the dates they fall on.
 */
export function targetDates(rule: Omit<TargetRule, 'amount' | 'mode'>, start: IsoDate, to: IsoDate): IsoDate[] {
  const anchor = rule.dueDate ?? LAST_DAY_ANCHOR;
  const from = rule.kind === 'custom' && anchor > start ? anchor : start;
  if (!rule.repeat) return anchor >= from && anchor <= to ? [anchor] : [];
  const dates: IsoDate[] = [];
  if (rule.unit === 'day' || rule.unit === 'week') {
    const step = rule.every * (rule.unit === 'week' ? 7 : 1);
    const first = Math.ceil((Date.parse(from) - Date.parse(anchor)) / 86_400_000 / step);
    for (let count = first; ; count++) {
      const date = addDays(anchor, count * step);
      if (date > to) return dates;
      dates.push(date);
    }
  }
  const step = rule.every * (rule.unit === 'year' ? 12 : 1);
  const [year, month, day] = anchor.split('-').map(Number) as [number, number, number];
  const months = (Number(from.slice(0, 4)) - year) * 12 + Number(from.slice(5, 7)) - month;
  for (let count = Math.floor(months / step) - 1; ; count++) {
    const shift = count * step;
    // Month ends are clamped, so the 31st is the last day of shorter months.
    const lastDay = new Date(Date.UTC(year, month - 1 + shift + 1, 0)).getUTCDate();
    const date = new Date(Date.UTC(year, month - 1 + shift, Math.min(day, lastDay))).toISOString().slice(0, 10);
    if (date > to) return dates;
    if (date >= from) dates.push(date);
  }
}

/** When a yearly target is next due, seen from a month: its due date, or once a month is past that, the same day in a later year. */
export function nextYearlyDate(rule: TargetRule & { dueDate: IsoDate }, month: Month): IsoDate {
  const first = `${month}-01`;
  return rule.dueDate >= first ? rule.dueDate : (targetDates(rule, first, addDays(first, 366))[0] as IsoDate);
}

/** Whether a target comes round at least once a month, so each time is funded in the month it falls in. */
export function isShortTarget(rule: Pick<TargetRule, 'repeat' | 'every' | 'unit'>): boolean {
  if (!rule.repeat) return false;
  return rule.unit === 'day' ? rule.every <= 31 : rule.unit === 'week' ? rule.every <= 4 : rule.unit === 'month' && rule.every === 1;
}

/**
 * Whether what a category has left over going into `month` counts towards
 * that month's target and bills, seen from the `current` month.
 *
 * Once a month has come, it does. Before then the money is taken to be for
 * the month it's in, so a later month needs money of its own: as in YNAB, a
 * monthly refill asks for its full amount ahead of time, as there's no knowing
 * what will still be spent. If it wasn't, the month then starts overfunded,
 * and auto budget takes back the extra. The exceptions are a longer target,
 * whose money is saved up over the months on purpose, and next month's daily
 * or weekly refill when nothing has been spent from the category this month.
 *
 * Without a target, all a category needs is what its scheduled payments come
 * to, so whatever this month's don't need counts (see `owedBefore`).
 */
export function leftoverCounts(rule: TargetRule | null, month: Month, current: Month, spent: boolean): boolean {
  if (month <= current || rule === null) return true;
  if (!isShortTarget(rule)) return true;
  return rule.mode === 'refill' && rule.unit !== 'month' && month === addMonths(current, 1) && !spent;
}

/**
 * How far through funding a target is. For one that comes round at least
 * monthly, that's the month's share; for a longer one, the whole amount,
 * found over a run of months.
 */
export interface TargetProgress {
  /** What's been found towards it so far. */
  saved: Minor;
  /** What it asks for in all. */
  total: Minor;
  /** How many even steps it's found in: months for a longer target, times it falls due in the month for a shorter one. */
  steps: number;
  /** How many of those steps should be found by the end of this month. */
  step: number;
  /** What should be found by the end of this month: an even share for each month so far, leaving out snoozed ones. */
  due: Minor;
}

export interface TargetMonth {
  /** What the target asks for in the month. */
  need: Minor;
  /** How much of it the month already has. */
  funded: Minor;
  /** When it falls due in the month. */
  dates: IsoDate[];
  /** How far through funding it, or null once a target that doesn't repeat is past. */
  progress: TargetProgress | null;
}

export interface TargetFunding {
  /** What was assigned to the category in a month. */
  assignedIn: (month: Month) => Minor;
  /** What the category had left over going into the month, if anything. */
  leftover: Minor;
  /** Whether the target is snoozed in a month, so asks for nothing then. */
  snoozedIn?: (month: Month) => boolean;
}

/** When a target that comes round less than monthly, or once, is next due, seen from a month: within one repeat of its start. */
function longDue(rule: TargetRule, month: Month): IsoDate {
  const firstDue = rule.dueDate as IsoDate;
  if (!rule.repeat) return firstDue;
  const first = `${month}-01`;
  const span = rule.every * { day: 1, week: 7, month: 31, year: 366 }[rule.unit];
  return targetDates(rule, first, addDays(firstDue > first ? firstDue : first, span))[0] as IsoDate;
}

/**
 * The day in a month when a longer target's share for it is put away: the day
 * of the month it's due on, or the last day of a shorter month. Null once a
 * target that doesn't repeat is past.
 */
export function shareDate(rule: TargetRule, month: Month): IsoDate | null {
  const due = longDue(rule, month);
  if (monthOf(due) < month) return null;
  // By months, it goes by the date it was set for: due on the 31st, it's put away on the 31st even if it's next due in June.
  const day = (rule.unit === 'month' || rule.unit === 'year' ? (rule.dueDate as IsoDate) : due).slice(8);
  return [`${month}-${day}`, lastDayOf(month)].sort()[0] as IsoDate;
}

const never = () => false;

/**
 * What a target asks of a month.
 *
 * - A target that comes round at least monthly asks for its amount each time
 *   it falls due in the month. To set aside, the month's assignments count;
 *   to refill, last month's leftover counts too.
 * - A longer one, or one that doesn't repeat, is spread over the months up to
 *   when it's due, from the month after it was last due (or the month it was
 *   set). Each month asks for an even share of what's still to find: to set
 *   aside, after what was assigned earlier in the run; to refill, after what's
 *   left over. A month that falls behind makes the later ones ask for more.
 * - Snoozed in the month, it asks for nothing. Only what's assigned counts as
 *   funded, so money taken out of the category still counts as owed to it. A
 *   short target isn't due at all that month. A longer one is still due when
 *   it was, so its share is found over the months up to then that aren't
 *   snoozed: earlier ones too, once they know of it.
 */
export function targetMonth(rule: TargetRule, setIn: Month, month: Month, funding: TargetFunding): TargetMonth {
  const assigned = funding.assignedIn(month);
  const first = `${month}-01`;
  const snoozedIn = funding.snoozedIn ?? never;
  const snoozed = snoozedIn(month);
  if (isShortTarget(rule)) {
    if (snoozed) return { need: 0, funded: assigned, dates: [], progress: null };
    const dates = targetDates(rule, first, addDays(`${addMonths(month, 1)}-01`, -1));
    const need = rule.amount * dates.length;
    const funded = assigned + (rule.mode === 'refill' ? funding.leftover : 0);
    return { need, funded, dates, progress: { saved: funded, total: need, steps: dates.length, step: dates.length, due: need } };
  }
  const firstDue = rule.dueDate as IsoDate;
  const due = longDue(rule, month);
  if (monthOf(due) < month) return { need: 0, funded: assigned, dates: [], progress: null };
  const before = rule.repeat && !(rule.kind === 'custom' && due === firstDue) ? stepBack(rule, due) : null;
  const start = before !== null && addMonths(monthOf(before), 1) > setIn ? addMonths(monthOf(before), 1) : setIn;
  const awake = (from: Month, to: Month) => monthRange(from, to).filter((each) => !snoozedIn(each)).length;
  const found =
    rule.mode === 'refill'
      ? funding.leftover
      : monthRange(start, addMonths(month, -1)).reduce((total, earlier) => total + funding.assignedIn(earlier), 0);
  return {
    need: snoozed ? 0 : Math.ceil(Math.max(rule.amount - found, 0) / awake(month, monthOf(due))),
    funded: assigned,
    dates: monthOf(due) === month ? [due] : [],
    progress: {
      saved: found + assigned,
      total: rule.amount,
      // With every month of the run snoozed, there are no steps to speak of.
      steps: Math.max(awake(start, monthOf(due)), 1),
      step: awake(start, month),
      due: dueBy(rule.amount, start, month, monthOf(due), snoozedIn),
    },
  };
}

/**
 * What a longer target should have found by the end of a month. Each month
 * before it is taken to have found an even share of what was left, not
 * knowing which later months would be snoozed, so having found what each
 * month asked for never counts as behind.
 */
function dueBy(amount: Minor, start: Month, month: Month, end: Month, snoozedIn: (month: Month) => boolean): Minor {
  let found = 0;
  for (const each of monthRange(start, month)) {
    if (snoozedIn(each)) continue;
    const left = monthRange(each, end).filter((later) => each !== month || !snoozedIn(later)).length;
    found += (amount - found) / left;
  }
  return Math.round(found);
}

/** The time a repeating target was due before `due`. */
function stepBack(rule: TargetRule, due: IsoDate): IsoDate {
  if (rule.unit === 'day' || rule.unit === 'week') return addDays(due, -rule.every * (rule.unit === 'week' ? 7 : 1));
  const months = rule.every * (rule.unit === 'year' ? 12 : 1);
  const [found] = targetDates(rule, `${addMonths(monthOf(due), -months)}-01`, addDays(due, -1));
  return found as IsoDate;
}
