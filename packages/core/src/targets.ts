import { sum, type Minor } from './money.ts';
import { addDays, addMonths, dayPartOf, lastDayOf, monthOf, monthRange, type IsoDate, type Month } from './month.ts';
import { addRepeats, longestRepeatDays, repeatDates, type RepeatUnit } from './repeats.ts';
import { LONGEST_MONTH_DAYS, LONGEST_YEAR_DAYS } from './units.ts';

export const TARGET_KINDS = ['weekly', 'monthly', 'yearly', 'custom'] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

export const TARGET_MODES = ['add', 'refill'] as const;
export type TargetMode = (typeof TARGET_MODES)[number];

export const TARGET_UNITS = ['day', 'week', 'month', 'year'] as const;
export type TargetUnit = (typeof TARGET_UNITS)[number];

export interface TargetRule {
  kind: TargetKind;
  mode: TargetMode;
  amount: Minor;
  dueDate: IsoDate | null;
  repeat: boolean;
  every: number;
  unit: TargetUnit;
}

export const LAST_DAY_ANCHOR: IsoDate = '2000-01-31';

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

const REPEAT_UNIT_OF: Record<TargetUnit, RepeatUnit> = { day: 'days', week: 'weeks', month: 'months', year: 'years' };

export function targetDates(rule: Omit<TargetRule, 'amount' | 'mode'>, start: IsoDate, to: IsoDate): IsoDate[] {
  const anchor = rule.dueDate ?? LAST_DAY_ANCHOR;
  const from = rule.kind === 'custom' && anchor > start ? anchor : start;
  if (!rule.repeat) return anchor >= from && anchor <= to ? [anchor] : [];
  return repeatDates(anchor, { count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] }, from, to);
}

export function nextYearlyDate(rule: TargetRule & { dueDate: IsoDate }, month: Month): IsoDate {
  const first = `${month}-01`;
  return rule.dueDate >= first ? rule.dueDate : (targetDates(rule, first, addDays(first, LONGEST_YEAR_DAYS))[0] as IsoDate);
}

const MOST_REPEATS_IN_MONTH: Record<TargetUnit, number> = { day: LONGEST_MONTH_DAYS, week: 4, month: 1, year: 0 };

export function isShortTarget({ repeat, every, unit }: Pick<TargetRule, 'repeat' | 'every' | 'unit'>): boolean {
  return repeat && every <= MOST_REPEATS_IN_MONTH[unit];
}

export function leftoverCounts(rule: TargetRule | null, month: Month, current: Month, spent: boolean): boolean {
  if (month <= current || rule === null) return true;
  if (!isShortTarget(rule)) return true;
  return rule.mode === 'refill' && rule.unit !== 'month' && month === addMonths(current, 1) && !spent;
}

export interface TargetProgress {
  saved: Minor;
  total: Minor;
  steps: number;
  step: number;
  due: Minor;
}

export interface TargetMonth {
  need: Minor;
  funded: Minor;
  dates: IsoDate[];
  progress: TargetProgress | null;
}

export interface TargetFunding {
  assignedIn: (month: Month) => Minor;
  leftover: Minor;
  snoozedIn?: (month: Month) => boolean;
}

function longDue(rule: TargetRule, month: Month): IsoDate {
  const firstDue = rule.dueDate as IsoDate;
  if (!rule.repeat) return firstDue;
  const first = `${month}-01`;
  const span = longestRepeatDays({ count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] });
  return targetDates(rule, first, addDays(firstDue > first ? firstDue : first, span))[0] as IsoDate;
}

const isByMonth = ({ unit }: TargetRule): boolean => unit === 'month' || unit === 'year';

export function shareDate(rule: TargetRule, month: Month): IsoDate | null {
  const due = longDue(rule, month);
  if (monthOf(due) < month) return null;
  const day = dayPartOf(isByMonth(rule) ? (rule.dueDate as IsoDate) : due);
  return [`${month}-${day}`, lastDayOf(month)].sort()[0] as IsoDate;
}

const never = () => false;

export function targetMonth(rule: TargetRule, setIn: Month, month: Month, funding: TargetFunding): TargetMonth {
  if (isShortTarget(rule)) return shortTargetMonth(rule, month, funding);
  const due = longDue(rule, month);
  if (monthOf(due) < month) return { need: 0, funded: funding.assignedIn(month), dates: [], progress: null };
  return longTargetMonth(rule, { start: firstSavingMonth(rule, due, setIn), month, due }, funding);
}

function shortTargetMonth(rule: TargetRule, month: Month, { assignedIn, leftover, snoozedIn = never }: TargetFunding): TargetMonth {
  const assigned = assignedIn(month);
  if (snoozedIn(month)) return { need: 0, funded: assigned, dates: [], progress: null };
  const dates = targetDates(rule, `${month}-01`, lastDayOf(month));
  const need = rule.amount * dates.length;
  const funded = assigned + (rule.mode === 'refill' ? leftover : 0);
  return { need, funded, dates, progress: { saved: funded, total: need, steps: dates.length, step: dates.length, due: need } };
}

interface SavingRun {
  start: Month;
  month: Month;
  due: IsoDate;
}

function firstSavingMonth(rule: TargetRule, due: IsoDate, setIn: Month): Month {
  const isFirstTime = !rule.repeat || (rule.kind === 'custom' && due === rule.dueDate);
  if (isFirstTime) return setIn;
  const afterLast = addMonths(monthOf(stepBack(rule, due)), 1);
  return afterLast > setIn ? afterLast : setIn;
}

function longTargetMonth(rule: TargetRule, { start, month, due }: SavingRun, funding: TargetFunding): TargetMonth {
  const { assignedIn, leftover, snoozedIn = never } = funding;
  const assigned = assignedIn(month);
  const end = monthOf(due);
  const awake = (from: Month, to: Month) => monthRange(from, to).filter((each) => !snoozedIn(each)).length;
  const found = rule.mode === 'refill' ? leftover : sum(monthRange(start, addMonths(month, -1)).map(assignedIn));
  return {
    need: snoozedIn(month) ? 0 : Math.ceil(Math.max(rule.amount - found, 0) / awake(month, end)),
    funded: assigned,
    dates: end === month ? [due] : [],
    progress: {
      saved: found + assigned,
      total: rule.amount,
      steps: Math.max(awake(start, end), 1),
      step: awake(start, month),
      due: dueBy(rule.amount, start, month, end, snoozedIn),
    },
  };
}

function dueBy(amount: Minor, start: Month, month: Month, end: Month, snoozedIn: (month: Month) => boolean): Minor {
  let found = 0;
  for (const each of monthRange(start, month)) {
    if (snoozedIn(each)) continue;
    const left = monthRange(each, end).filter((later) => each !== month || !snoozedIn(later)).length;
    found += (amount - found) / left;
  }
  return Math.round(found);
}

function stepBack(rule: TargetRule, due: IsoDate): IsoDate {
  const repeat = { count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] };
  if (!isByMonth(rule)) return addRepeats(due, repeat, -1);
  const [found] = targetDates(rule, addRepeats(`${monthOf(due)}-01`, repeat, -1), addDays(due, -1));
  return found as IsoDate;
}
