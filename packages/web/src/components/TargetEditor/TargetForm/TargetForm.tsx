import {
  type Month,
  type TargetRule,
  type TargetKind,
  type TargetMode,
  toDecimalString,
  nextYearlyDate,
  type TargetUnit,
  formatMonth,
  isShortTarget,
} from '@budget/core';
import { type ReactNode, useState, type FormEvent } from 'react';
import { weekday, LAST_DAY, firstWeekday, pad, WEEKDAYS, UNITS } from '../target-dates.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { money } from '../../../lib/format.ts';
import { Flex, Segmented, Typography, Button } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { FocusOnceOpen } from '../../FocusOnceOpen/FocusOnceOpen.tsx';
import { TextField } from '../../TextField/TextField.tsx';
import { SelectField } from '../../SelectField/SelectField.tsx';
import { ordinal } from '../../../lib/describe-target.ts';
import { ModeField } from '../ModeField/ModeField.tsx';
import { SwitchField } from '../../SwitchField/SwitchField.tsx';
import { NumberField } from '../../NumberField/NumberField.tsx';

export function TargetForm({
  month,
  rule,
  setHere,
  extra,
  onCancel,
  onDelete,
  onSave,
}: {
  month: Month;
  rule: TargetRule | null;
  setHere: boolean;
  extra?: (isShort: boolean) => ReactNode;
  onCancel: () => void;
  onDelete?: (() => void) | undefined;
  onSave: (rule: TargetRule) => void;
}) {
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

  const submit = (event: FormEvent) => {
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
          ? { ...base, dueDate: `2000-01-${pad(dayOfMonth)}`, unit: 'month' }
          : kind === 'yearly'
            ? { ...base, dueDate: date, unit: 'year' }
            : { ...base, dueDate: date, repeat, every, unit },
    );
  };

  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <Muted small>
          {rule === null || setHere
            ? `Applies from ${formatMonth(month)} until a later month sets another.`
            : `Carried on from an earlier month. Saving applies from ${formatMonth(month)} on.`}
        </Muted>
        <Segmented<TargetKind>
          block
          aria-label="How often"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'weekly', label: 'Weekly' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'yearly', label: 'Yearly' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
        <FocusOnceOpen>
          <TextField
            label={kind === 'custom' ? 'Amount' : 'I need'}
            value={text}
            onChange={(next) => {
              setText(next);
              setProblem(null);
            }}
            inputMode="decimal"
            placeholder="£0.00"
          />
        </FocusOnceOpen>
        {kind === 'weekly' && (
          <SelectField
            label="Every"
            value={String(day)}
            onChange={(next) => {
              setDay(Number(next));
            }}
            options={WEEKDAYS.map((label, index) => ({ value: String(index), label }))}
          />
        )}
        {kind === 'monthly' && (
          <SelectField
            label="By"
            value={String(dayOfMonth)}
            onChange={(next) => {
              setDayOfMonth(Number(next));
            }}
            options={[
              ...Array.from({ length: LAST_DAY - 1 }, (_item, index) => ({ value: String(index + 1), label: `The ${ordinal(index + 1)}` })),
              { value: String(LAST_DAY), label: 'Last day of the month' },
            ]}
          />
        )}
        {kind === 'yearly' && <TextField label="By" type="date" value={date} onChange={setDate} />}
        <ModeField
          label={kind === 'custom' ? 'I want to' : kind === 'yearly' ? 'Next year I want to' : 'Next month I want to'}
          value={mode}
          onChange={setMode}
          options={modes}
        />
        {kind === 'custom' && (
          <>
            <TextField label="Due on" type="date" value={date} onChange={setDate} />
            <SwitchField label="Repeat" checked={repeat} onChange={setRepeat} />
            {repeat && (
              <Flex gap={8}>
                <NumberField label="Every" value={every} onChange={setEvery} min={1} max={365} precision={0} style={{ flex: 1 }} />
                <SelectField
                  label="Unit"
                  value={unit}
                  onChange={(next) => {
                    setUnit(next as TargetUnit);
                  }}
                  options={UNITS}
                  style={{ flex: 1 }}
                />
              </Flex>
            )}
          </>
        )}
        {extra?.(kind === 'weekly' || kind === 'monthly' || (kind === 'custom' && isShortTarget({ repeat, every, unit })))}
        {problem && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {problem}
          </Typography.Text>
        )}
        <Flex gap={8} justify="end">
          {onDelete && (
            <Button danger onClick={onDelete} style={{ marginRight: 'auto' }}>
              Delete
            </Button>
          )}
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="primary" htmlType="submit">
            Save target
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
