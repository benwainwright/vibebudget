import { useState, type SubmitEvent } from 'react';
import { twoDigits, type TargetKind, type TargetMode, toDecimalString, nextYearlyDate, type TargetUnit } from '@budget/core';
import { weekday, LAST_DAY, firstWeekday } from '../target-dates.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { money } from '../../../lib/format.ts';
import { type TargetFormProperties } from './TargetForm.tsx';

export function useTargetForm({ month, rule, onSave }: Pick<TargetFormProperties, 'month' | 'rule' | 'onSave'>) {
  const [kind, setKind] = useState<TargetKind>(rule?.kind ?? 'monthly');
  const [mode, setMode] = useState<TargetMode>(rule?.mode ?? 'add');
  const [text, setText] = useState(rule ? toDecimalString(rule.amount) : '');
  const due = rule?.dueDate ?? null;
  const [day, setDay] = useState(rule?.kind === 'weekly' && due ? weekday(due) : 6);
  const [dayOfMonth, setDayOfMonth] = useState(rule?.kind === 'monthly' && due ? Number(due.slice(8)) : LAST_DAY);
  const [date, setDate] = useState(() => {
    if (rule === null || due === null) return '';
    if (rule.kind === 'yearly') return nextYearlyDate({ ...rule, dueDate: due }, month);
    return rule.kind === 'custom' ? due : '';
  });
  const [repeat, setRepeat] = useState(rule?.repeat ?? true);
  const [every, setEvery] = useState(rule?.every ?? 1);
  const [unit, setUnit] = useState<TargetUnit>(rule?.kind === 'custom' ? rule.unit : 'month');
  const [problem, setProblem] = useState<string | null>(null);
  const amount = parseMoneyInput(text);
  const shown = amount === null ? '' : money(Math.abs(amount));
  const per = kind === 'weekly' ? '/week' : '';
  const modes = [
    {
      value: 'add' as const,
      label: kind === 'custom' ? `Set aside ${shown}` : `Set aside another ${shown}${per}`,
      help: 'For bills, subscriptions and saving over time. Leftover money stays on top.',
    },
    {
      value: 'refill' as const,
      label: `Refill up to ${shown}${per}`,
      help: 'For fuel, fun money and eating out. Leftover money counts towards the next one.',
    },
  ];
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (amount === null || amount === 0) {
      setProblem('Enter an amount, such as 46 or 12.50');
      return;
    }
    const isNeedsDate = kind === 'yearly' || kind === 'custom';
    if (isNeedsDate && !date) {
      setProblem('Choose when it’s due');
      return;
    }
    const base = { kind, mode, amount: Math.abs(amount), repeat: true, every: 1 };
    onSave(
      kind === 'weekly'
        ? { ...base, dueDate: firstWeekday(month, day), unit: 'week' }
        : kind === 'monthly'
          ? { ...base, dueDate: `2000-01-${twoDigits(dayOfMonth)}`, unit: 'month' }
          : kind === 'yearly'
            ? { ...base, dueDate: date, unit: 'year' }
            : { ...base, dueDate: date, repeat, every, unit },
    );
  };
  return {
    kind,
    setKind,
    mode,
    setMode,
    text,
    setText,
    day,
    setDay,
    dayOfMonth,
    setDayOfMonth,
    date,
    setDate,
    repeat,
    setRepeat,
    every,
    setEvery,
    unit,
    setUnit,
    problem,
    setProblem,
    modes,
    submit,
  };
}
