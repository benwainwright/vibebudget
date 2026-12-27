import { required, valueFor } from './lookup.ts';
import { inTextOrder } from './collections.ts';
import { sum, type Minor } from './money.ts';
import {
  addDays,
  addMonths,
  dayPartOf,
  lastDayOf,
  monthOf,
  monthRange,
  type IsoDate,
  type Month,
} from './month.ts';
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

export function ruleOf(
  target: Partial<Omit<TargetRule, 'amount'>> & { amount: Minor },
): TargetRule {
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

const REPEAT_UNIT_OF: Record<TargetUnit, RepeatUnit> = {
  day: 'days',
  week: 'weeks',
  month: 'months',
  year: 'years',
};

export function targetDates({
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
  return repeatDates({
    anchor,
    repeat: { count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] },
    from,
    to,
  });
}

export function nextYearlyDate(rule: TargetRule & { dueDate: IsoDate }, month: Month): IsoDate {
  const first = `${month}-01`;
  return rule.dueDate >= first
    ? rule.dueDate
    : required(targetDates({ rule, start: first, to: addDays(first, LONGEST_YEAR_DAYS) })[0]);
}

const MOST_REPEATS_IN_MONTH: Record<TargetUnit, number> = {
  day: LONGEST_MONTH_DAYS,
  week: 4,
  month: 1,
  year: 0,
};

export function isShortTarget({
  repeat,
  every,
  unit,
}: Pick<TargetRule, 'repeat' | 'every' | 'unit'>): boolean {
  return repeat && every <= valueFor(MOST_REPEATS_IN_MONTH, unit);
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
  assignedIn: (month: Month) => Minor;
  leftover: Minor;
  snoozedIn: (month: Month) => boolean;
  givenUpIn: (month: Month) => Minor;
}

function longDue(rule: TargetRule, month: Month): IsoDate {
  const firstDue = required(rule.dueDate);
  if (!rule.repeat) {
    return firstDue;
  }
  const first = `${month}-01`;
  const span = longestRepeatDays({ count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] });
  return required(
    targetDates({ rule, start: first, to: addDays(firstDue > first ? firstDue : first, span) })[0],
  );
}

const isByMonth = ({ unit }: TargetRule): boolean => unit === 'month' || unit === 'year';

export function shareDate(rule: TargetRule, month: Month): IsoDate | null {
  const due = longDue(rule, month);
  if (monthOf(due) < month) {
    return null;
  }

  const day = dayPartOf(isByMonth(rule) ? required(rule.dueDate) : due);
  return required([`${month}-${day}`, lastDayOf(month)].toSorted(inTextOrder)[0]);
}

export function lessGivenUp(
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

export function targetMonth({ rule, setIn, month, funding }: TargetMonthInput): TargetMonth {
  const givenUp = funding.givenUpIn(month);
  if (isShortTarget(rule)) {
    return shortTargetLessGivenUp(
      shortTargetMonth({ rule, month, targetFunding: funding }),
      givenUp,
    );
  }
  const due = longDue(rule, month);
  const asked =
    monthOf(due) < month
      ? { need: 0, funded: funding.assignedIn(month), dates: [], progress: null }
      : longTargetMonth({
          rule,
          savingRun: { start: firstSavingMonth({ rule, due, setIn }), month, due },
          funding,
        });
  return { ...asked, ...lessGivenUp(asked, givenUp) };
}

function shortTargetLessGivenUp(asked: TargetMonth, givenUp: Minor): TargetMonth {
  const { need, funded } = lessGivenUp(asked, givenUp);
  return {
    ...asked,
    need,
    funded,
    progress: asked.progress && { ...asked.progress, saved: funded, total: need, due: need },
  };
}

interface ShortTargetMonthInput {
  rule: TargetRule;
  month: Month;
  targetFunding: TargetFunding;
}

function shortTargetMonth({
  rule,
  month,
  targetFunding: { assignedIn, leftover, snoozedIn },
}: ShortTargetMonthInput): TargetMonth {
  const assigned = assignedIn(month);
  if (snoozedIn(month)) {
    return { need: 0, funded: assigned, dates: [], progress: null };
  }
  const dates = targetDates({ rule, start: `${month}-01`, to: lastDayOf(month) });
  const need = rule.amount * dates.length;
  const funded = assigned + (rule.mode === 'refill' ? leftover : 0);
  return {
    need,
    funded,
    dates,
    progress: { saved: funded, total: need, steps: dates.length, step: dates.length, due: need },
  };
}

interface SavingRun {
  start: Month;
  month: Month;
  due: IsoDate;
}

function firstSavingMonth({
  rule,
  due,
  setIn,
}: {
  rule: TargetRule;
  due: IsoDate;
  setIn: Month;
}): Month {
  const isFirstTime = !rule.repeat || (rule.kind === 'custom' && due === rule.dueDate);
  if (isFirstTime) {
    return setIn;
  }
  const afterLast = addMonths(monthOf(stepBack(rule, due)), 1);
  return afterLast > setIn ? afterLast : setIn;
}

interface LongTargetMonthInput {
  rule: TargetRule;
  savingRun: SavingRun;
  funding: TargetFunding;
}

function longTargetMonth({
  rule,
  savingRun: { start, month, due },
  funding,
}: LongTargetMonthInput): TargetMonth {
  const { assignedIn, leftover, snoozedIn, givenUpIn } = funding;
  const assigned = assignedIn(month);
  const end = monthOf(due);
  const awake = (from: Month, to: Month) =>
    monthRange(from, to).filter((each) => !snoozedIn(each)).length;
  const found =
    rule.mode === 'refill'
      ? leftover
      : sum(monthRange(start, addMonths(month, -1)).map((month) => assignedIn(month)));
  return {
    need: snoozedIn(month) ? 0 : Math.ceil(Math.max(rule.amount - found, 0) / awake(month, end)),
    funded: assigned,
    dates: end === month ? [due] : [],
    progress: {
      saved: found + assigned,
      total: rule.amount,

      steps: Math.max(awake(start, end), 1),
      step: awake(start, month),
      due: dueBy({ amount: rule.amount, start, month, end, snoozedIn, givenUpIn }),
    },
  };
}

interface DueByInput {
  amount: Minor;
  start: Month;
  month: Month;
  end: Month;
  snoozedIn: (month: Month) => boolean;
  givenUpIn: (month: Month) => Minor;
}

function dueBy({ amount, start, month, end, snoozedIn, givenUpIn }: DueByInput): Minor {
  let found = 0;
  for (const each of monthRange(start, month)) {
    if (snoozedIn(each)) {
      continue;
    }
    const left = monthRange(each, end).filter(
      (later) => each !== month || !snoozedIn(later),
    ).length;
    found = Math.max(found + (amount - found) / left - givenUpIn(each), 0);
  }
  return Math.round(found);
}

function stepBack(rule: TargetRule, due: IsoDate): IsoDate {
  const repeat = { count: rule.every, unit: REPEAT_UNIT_OF[rule.unit] };
  if (!isByMonth(rule)) {
    return addRepeats({ date: due, repeat, times: -1 });
  }
  const [found] = targetDates({
    rule,
    start: addRepeats({ date: `${monthOf(due)}-01`, repeat, times: -1 }),
    to: addDays(due, -1),
  });
  return required(found);
}
