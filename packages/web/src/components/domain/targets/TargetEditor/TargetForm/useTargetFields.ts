import {
  computeDayOfMonth as dayOfMonthOf,
  LONGEST_MONTH_DAYS as LAST_DAY,
  getNextYearlyDate,
  toDecimalString,
  type Month,
  type TargetKind,
  type TargetMode,
  type TargetRule,
  type TargetUnit,
  hasText,
} from '@budget/core';
import { useState } from 'react';
import { computeWeekday } from '#src/components/domain/targets/TargetEditor/target-dates.ts';
import { blankTarget } from './blank-target.ts';

const SATURDAY = 6;

function getStartingDate(rule: TargetRule, month: Month) {
  const { kind, dueDate } = rule;
  if (dueDate === null) {
    return '';
  }
  if (kind === 'yearly') {
    return getNextYearlyDate({ ...rule, dueDate }, month);
  }
  return kind === 'custom' ? dueDate : '';
}

export function useTargetFields(rule: TargetRule | null, month: Month) {
  const start = rule ?? blankTarget;
  const due = start.dueDate;
  const [kind, setKind] = useState<TargetKind>(start.kind);
  const [mode, setMode] = useState<TargetMode>(start.mode);
  const [text, setText] = useState(rule ? toDecimalString(rule.amount) : '');
  const [day, setDay] = useState(hasText(due) && start.kind === 'weekly' ? computeWeekday(due) : SATURDAY);
  const [dayOfMonth, setDayOfMonth] = useState(hasText(due) && start.kind === 'monthly' ? dayOfMonthOf(due) : LAST_DAY);
  const [date, setDate] = useState(() => getStartingDate(start, month));
  const [repeat, setRepeat] = useState(start.repeat);
  const [every, setEvery] = useState(start.every);
  const [unit, setUnit] = useState<TargetUnit>(start.kind === 'custom' ? start.unit : 'month');
  const basics = { kind, setKind, mode, setMode, text, setText, day, setDay, dayOfMonth, setDayOfMonth };
  const entered = [kind, mode, text, day, dayOfMonth, date, repeat, every, unit];
  return { ...basics, entered, date, setDate, repeat, setRepeat, every, setEvery, unit, setUnit };
}
