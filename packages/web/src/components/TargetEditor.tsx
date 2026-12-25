import {
  addDays,
  addMonths,
  formatMonth,
  isShortTarget,
  nextYearlyDate,
  targetDates,
  toDecimalString,
  type Minor,
  type Month,
  type TargetKind,
  type TargetMode,
  type TargetRule,
  type TargetUnit,
} from '@budget/core';
import { Button, Flex, Segmented, Select, Typography } from 'antd';
import { useState, type FormEvent, type ReactNode } from 'react';
import { formatDate, money, parseMoneyInput } from '../format.ts';
import { Field, Muted, NumberField, PlainButton, SelectField, SwitchField, TextField } from '../ui.tsx';
import { FocusOnceOpen, SlideIn } from './SlideIn.tsx';

interface Props {
  name: string;
  month: Month;
  rule: TargetRule | null;
  /** What the target asks of this month. */
  need: Minor | null;
  /** How much of `need` the month has. */
  funded: Minor;
  /** Whether this month sets the target, rather than carrying on an earlier month's. */
  setHere: boolean;
  /** The earlier month's target that this month's took over from, if there is one to go back to. */
  before: TargetRule | null;
  /** Whether it's snoozed this month. */
  snoozed: boolean;
  disabled?: boolean;
  onSave: (rule: TargetRule | null) => void;
  /** Goes back to `before`. */
  onReset: (before: TargetRule) => void;
  onSnooze: (snoozed: boolean) => void;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const UNITS: { value: TargetUnit; label: string }[] = [
  { value: 'day', label: 'Day' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
];
/** The last day of the month: the 31st, clamped to shorter months. */
const LAST_DAY = 31;
export const ordinal = (day: number) =>
  `${String(day)}${day % 10 === 1 && day !== 11 ? 'st' : day % 10 === 2 && day !== 12 ? 'nd' : day % 10 === 3 && day !== 13 ? 'rd' : 'th'}`;
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const pad = (value: number) => String(value).padStart(2, '0');

/** The first date on or after the month's first day that falls on `day` of the week. */
function firstWeekday(month: Month, day: number): string {
  const first = `${month}-01`;
  const date = new Date(`${first}T00:00:00Z`);
  date.setUTCDate(1 + ((day - date.getUTCDay() + 7) % 7));
  return date.toISOString().slice(0, 10);
}

/** Says what a target asks for, such as "£46.00 every Saturday". */
export function describeTarget(rule: TargetRule): string {
  const amount = money(rule.amount);
  const due = rule.dueDate;
  switch (rule.kind) {
    case 'weekly':
      return `${amount} every ${String(WEEKDAYS[weekday(due as string)])}`;
    case 'monthly': {
      const day = due === null ? LAST_DAY : Number(due.slice(8));
      return `${amount} by the ${day === LAST_DAY ? 'last day' : ordinal(day)} of each month`;
    }
    case 'yearly':
      return `${amount} by ${formatDate(due as string).replace(/ \d{4}$/, '')} each year`;
    case 'custom': {
      if (!rule.repeat) return `${amount} by ${formatDate(due as string)}`;
      const unit = rule.unit + (rule.every === 1 ? '' : 's');
      return `${amount} every ${rule.every === 1 ? '' : `${String(rule.every)} `}${unit} from ${formatDate(due as string)}`;
    }
  }
}

/**
 * A category's target, under its name on the budget: weekly, monthly, yearly
 * or custom, to set aside another amount each time or to refill up to it.
 * A target carries on into later months until a later month sets another,
 * so saving one here changes this month and those after it. Snoozing it is
 * for this month alone.
 */
export function TargetEditor({ name, month, rule, need, funded, setHere, before, snoozed, disabled, onSave, onReset, onSnooze }: Props) {
  const toGo = need === null || snoozed ? 0 : Math.max(need - funded, 0);
  const [opened, setOpened] = useState(false);
  // The budget has one per category, so the panel is only made while it's wanted.
  const [shown, setShown] = useState(false);

  const save = (next: TargetRule | null) => {
    setOpened(false);
    onSave(next);
  };

  return (
    <>
      <PlainButton
        aria-label={`Target for ${name}`}
        disabled={disabled}
        onClick={() => {
          setShown(true);
          setOpened(true);
        }}
      >
        <Typography.Text
          type={rule && toGo === 0 && !snoozed ? 'success' : 'secondary'}
          style={{ fontSize: 12, textDecoration: rule === null ? undefined : 'underline dotted' }}
        >
          {rule === null
            ? 'Set target'
            : snoozed
              ? `Target ${describeTarget(rule)} · snoozed this month`
              : toGo === 0
                ? `Target ${describeTarget(rule)}`
                : `Target ${describeTarget(rule)} · ${money(toGo)} ${isShortTarget(rule) ? 'to go' : 'to add this month'}`}
        </Typography.Text>
      </PlainButton>
      {shown && (
        <SlideIn
          open={opened}
          title={`Target for ${name}`}
          onClose={() => {
            setOpened(false);
          }}
          onClosed={() => {
            setShown(false);
          }}
        >
          {rule && (
            <Snooze
              month={month}
              rule={rule}
              snoozed={snoozed}
              onChange={(next) => {
                setOpened(false);
                onSnooze(next);
              }}
            />
          )}
          {before && (
            <Flex vertical gap={8} align="flex-start" className="target-action">
              <Button
                onClick={() => {
                  setOpened(false);
                  onReset(before);
                }}
              >
                Reset to earlier target
              </Button>
              <Muted small>
                Goes back to {describeTarget(before)}, as it was before you changed it in {formatMonth(month)}.
              </Muted>
            </Flex>
          )}
          <TargetForm
            month={month}
            rule={rule}
            setHere={setHere}
            onCancel={() => {
              setOpened(false);
            }}
            onDelete={
              rule
                ? () => {
                    save(null);
                  }
                : undefined
            }
            onSave={save}
          />
        </SlideIn>
      )}
    </>
  );
}

/** Says what snoozing a target in a month does to it afterwards. */
function snoozeEffect(rule: TargetRule, month: Month): string {
  if (isShortTarget(rule)) return `It’s back as normal in ${formatMonth(addMonths(month, 1))}.`;
  const dueNow = targetDates(rule, `${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1)).length > 0;
  return dueNow
    ? 'It’s due this month, so there are no later months to make up the difference before then.'
    : 'The other months up to when it’s due make up the difference.';
}

/** Snoozes a target in one month, or wakes it, apart from changing the target itself. */
export function Snooze({
  month,
  rule,
  snoozed,
  onChange,
}: {
  month: Month;
  rule: TargetRule;
  snoozed: boolean;
  onChange: (snoozed: boolean) => void;
}) {
  return (
    <Flex vertical gap={8} align="flex-start" className="target-action">
      <Button
        onClick={() => {
          onChange(!snoozed);
        }}
      >
        {snoozed ? `Stop snoozing in ${formatMonth(month)}` : `Snooze in ${formatMonth(month)}`}
      </Button>
      <Muted small>
        {snoozed ? 'Snoozed, so it asks for no money this month.' : 'It’ll ask for no money this month.'} Scheduled payments are still
        funded. {snoozeEffect(rule, month)}
      </Muted>
    </Flex>
  );
}

/** What a target asks for, to set or change it from a month on. */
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
  /** More to choose, above the buttons, given whether the target would come round at least monthly. */
  extra?: (short: boolean) => ReactNode;
  onCancel: () => void;
  onDelete?: () => void;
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
    const needsDate = kind === 'yearly' || kind === 'custom';
    if (needsDate && !date) {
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
          {rule !== null && !setHere
            ? `Carried on from an earlier month. Saving applies from ${formatMonth(month)} on.`
            : `Applies from ${formatMonth(month)} until a later month sets another.`}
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
              ...Array.from({ length: LAST_DAY - 1 }, (_, index) => ({ value: String(index + 1), label: `The ${ordinal(index + 1)}` })),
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

/** Set aside another amount, or refill up to it, with a line on what each is for. */
function ModeField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: TargetMode;
  onChange: (mode: TargetMode) => void;
  options: { value: TargetMode; label: string; help: string }[];
}) {
  return (
    <Field label={label}>
      {(id) => (
        <Select<TargetMode>
          id={id}
          value={value}
          onChange={onChange}
          options={options.map((option) => ({ value: option.value, label: option.label, help: option.help }))}
          optionRender={(option) => (
            <Flex vertical style={{ whiteSpace: 'normal' }}>
              <span>{option.label}</span>
              <Muted small>{(option.data as { help: string }).help}</Muted>
            </Flex>
          )}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}
