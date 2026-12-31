import { requirePresent, getValue } from './lookup.ts';
import { compareText } from './collections.ts';
import { sum, type Minor } from './money.ts';
import { addDays, addMonths, getDayPartOf, getLastDayOf, getMonthOf, listMonths, type IsoDate, type Month } from './month.ts';
import { addRepeats, computeLongestRepeatDays, listRepeatDates, type RepeatUnit } from './repeats.ts';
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

export function buildRuleOf(target: Partial<Omit<TargetRule, 'amount'>> & { amount: Minor }): TargetRule {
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

export function listTargetDates({
  rule,
  start,
  to,
}: {
  rule: Omit<TargetRule, 'amount' | 'mode'>;
  start: IsoDate;
  to: IsoDate;
}): IsoDate[] {
  const anchor = rule.dueDate ?? LAST_DAY_ANCHOR;
  const from = rule.kind === 'custom' && anchor > start ? anchor : start;
  if (!rule.repeat) {
    return anchor >= from && anchor <= to ? [anchor] : [];
  }
  return listRepeatDates({ anchor, repeat: { count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] }, from, to });
}

export function getNextYearlyDate(rule: TargetRule & { dueDate: IsoDate }, month: Month): IsoDate {
  const first = `${month}-01`;
  return rule.dueDate >= first
    ? rule.dueDate
    : requirePresent(listTargetDates({ rule, start: first, to: addDays(first, LONGEST_YEAR_DAYS) })[0]);
}

const MOST_REPEATS_IN_MONTH: Record<TargetUnit, number> = { day: LONGEST_MONTH_DAYS, week: 4, month: 1, year: 0 };

export function isShortTarget({ repeat, every, unit }: Pick<TargetRule, 'repeat' | 'every' | 'unit'>): boolean {
  return repeat && every <= getValue(MOST_REPEATS_IN_MONTH, unit);
}

interface LeftoverCountsInput {
  rule: TargetRule | null;
  month: Month;
  current: Month;
  spent: boolean;
}

export function isLeftoverCounted({ rule, month, current, spent }: LeftoverCountsInput): boolean {
  if (rule === null || month <= current || !isShortTarget(rule)) {
    return true;
  }
  const isNextMonth = month === addMonths(current, 1);
  return isNextMonth && !spent && rule.mode === 'refill' && rule.unit !== 'month';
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
  computeAssignedIn: (month: Month) => Minor;
  leftover: Minor;
  isSnoozedIn: (month: Month) => boolean;
  computeGivenUpIn: (month: Month) => Minor;
  computePaidInCashIn?: (month: Month) => Minor;
}

function getLongDue(rule: TargetRule, month: Month): IsoDate {
  const firstDue = requirePresent(rule.dueDate);
  if (!rule.repeat) {
    return firstDue;
  }
  const first = `${month}-01`;
  const span = computeLongestRepeatDays({ count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] });
  return requirePresent(listTargetDates({ rule, start: first, to: addDays(firstDue > first ? firstDue : first, span) })[0]);
}

const isByMonth = ({ unit }: TargetRule): boolean => unit === 'month' || unit === 'year';

export function shareDate(rule: TargetRule, month: Month): IsoDate | null {
  const due = getLongDue(rule, month);
  if (getMonthOf(due) < month) {
    return null;
  }

  const day = getDayPartOf(isByMonth(rule) ? requirePresent(rule.dueDate) : due);
  return requirePresent([`${month}-${day}`, getLastDayOf(month)].toSorted(compareText)[0]);
}

export function subtractGivenUp(
  { need, funded }: Pick<TargetMonth, 'need' | 'funded'>,
  givenUp: Minor,
): Pick<TargetMonth, 'need' | 'funded'> {
  const beyondNeed = Math.max(givenUp - need, 0);
  return { need: need - givenUp + beyondNeed, funded: funded + beyondNeed };
}

interface TargetMonthInput {
  rule: TargetRule;
  setIn: Month;
  month: Month;
  funding: TargetFunding;
}

export function buildTargetMonth({ rule, setIn, month, funding }: TargetMonthInput): TargetMonth {
  const givenUp = funding.computeGivenUpIn(month);
  if (isShortTarget(rule)) {
    const paidInCash = funding.computePaidInCashIn?.(month) ?? 0;
    return reduceShortTarget(buildShortTargetMonth({ rule, month, targetFunding: funding }), givenUp + paidInCash);
  }
  const due = getLongDue(rule, month);
  const asked =
    getMonthOf(due) < month
      ? { need: 0, funded: funding.computeAssignedIn(month), dates: [], progress: null }
      : buildLongTargetMonth({ rule, savingRun: { start: getFirstSavingMonth({ rule, due, setIn }), month, due }, funding });
  return { ...asked, ...subtractGivenUp(asked, givenUp) };
}

function reduceShortTarget(asked: TargetMonth, less: Minor): TargetMonth {
  const { need, funded } = subtractGivenUp(asked, less);
  return { ...asked, need, funded, progress: asked.progress && { ...asked.progress, saved: funded, total: need, due: need } };
}

interface ShortTargetMonthInput {
  rule: TargetRule;
  month: Month;
  targetFunding: TargetFunding;
}

function buildShortTargetMonth({
  rule,
  month,
  targetFunding: { computeAssignedIn, leftover, isSnoozedIn },
}: ShortTargetMonthInput): TargetMonth {
  const assigned = computeAssignedIn(month);
  if (isSnoozedIn(month)) {
    return { need: 0, funded: assigned, dates: [], progress: null };
  }
  const dates = listTargetDates({ rule, start: `${month}-01`, to: getLastDayOf(month) });
  const need = rule.amount * dates.length;
  const funded = assigned + (rule.mode === 'refill' ? leftover : 0);
  return { need, funded, dates, progress: { saved: funded, total: need, steps: dates.length, step: dates.length, due: need } };
}

interface SavingRun {
  start: Month;
  month: Month;
  due: IsoDate;
}

function getFirstSavingMonth({ rule, due, setIn }: { rule: TargetRule; due: IsoDate; setIn: Month }): Month {
  const isFirstTime = !rule.repeat || (rule.kind === 'custom' && due === rule.dueDate);
  if (isFirstTime) {
    return setIn;
  }
  const afterLast = addMonths(getMonthOf(stepBack(rule, due)), 1);
  return afterLast > setIn ? afterLast : setIn;
}

interface LongTargetMonthInput {
  rule: TargetRule;
  savingRun: SavingRun;
  funding: TargetFunding;
}

function buildLongTargetMonth({ rule, savingRun: { start, month, due }, funding }: LongTargetMonthInput): TargetMonth {
  const { computeAssignedIn, leftover, isSnoozedIn, computeGivenUpIn } = funding;
  const assigned = computeAssignedIn(month);
  const end = getMonthOf(due);
  const countAwakeMonths = (from: Month, to: Month) => listMonths(from, to).filter((each) => !isSnoozedIn(each)).length;
  const found = rule.mode === 'refill' ? leftover : sum(listMonths(start, addMonths(month, -1)).map((month) => computeAssignedIn(month)));
  const need = isSnoozedIn(month) ? 0 : Math.ceil(Math.max(rule.amount - found, 0) / countAwakeMonths(month, end));
  const isSaved = found + assigned >= rule.amount;
  return {
    need,
    funded: isSaved ? Math.max(assigned, need) : assigned,
    dates: end === month ? [due] : [],
    progress: {
      saved: found + assigned,
      total: rule.amount,

      steps: Math.max(countAwakeMonths(start, end), 1),
      step: countAwakeMonths(start, month),
      due: computeDueBy({ amount: rule.amount, start, month, end, isSnoozedIn, computeGivenUpIn }),
    },
  };
}

interface DueByInput {
  amount: Minor;
  start: Month;
  month: Month;
  end: Month;
  isSnoozedIn: (month: Month) => boolean;
  computeGivenUpIn: (month: Month) => Minor;
}

function computeDueBy({ amount, start, month, end, isSnoozedIn, computeGivenUpIn }: DueByInput): Minor {
  let found = 0;
  for (const each of listMonths(start, month)) {
    if (isSnoozedIn(each)) {
      continue;
    }
    const left = listMonths(each, end).filter((later) => each !== month || !isSnoozedIn(later)).length;
    found = Math.max(found + (amount - found) / left - computeGivenUpIn(each), 0);
  }
  return Math.round(found);
}

function stepBack(rule: TargetRule, due: IsoDate): IsoDate {
  const repeat = { count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] };
  if (!isByMonth(rule)) {
    return addRepeats({ date: due, repeat, times: -1 });
  }
  const [found] = listTargetDates({ rule, start: addRepeats({ date: `${getMonthOf(due)}-01`, repeat, times: -1 }), to: addDays(due, -1) });
  return requirePresent(found);
}
