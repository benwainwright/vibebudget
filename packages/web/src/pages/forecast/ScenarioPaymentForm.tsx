import { toDecimalString, type IsoDate, type Month, type RecurringTransaction, type ScenarioPayment, type TargetRule } from '@budget/core';
import { Button, Flex, Typography } from 'antd';
import { useState, type FormEvent } from 'react';
import { FocusOnceOpen } from '../../components/SlideIn.tsx';
import { FrequencyField } from '../../components/FrequencyField.tsx';
import { describeTarget } from '../../components/TargetEditor.tsx';
import { formatDate, parseMoneyInput } from '../../format.ts';
import { Muted, SwitchField, TextField } from '../../ui.tsx';

/** A payment or income of a scenario being added or changed. */
export interface EditedPayment {
  kind: 'income' | 'recurring' | 'one-off';
  /** What the form starts from. An amount of nothing is one still to enter. */
  payment: ScenarioPayment;
  /** The budget's schedule it stands in for, if it does. */
  replaces: RecurringTransaction | null;
  /** The month it was opened from, if it was. */
  month: Month | null;
  /** The target of the category it's in, if it has one and the payment is new to it. */
  target: { rule: TargetRule; short: boolean } | null;
}

/** How much, how often and what for: a payment that's only in the scenario, so it has nothing to recognise it by. */
export function ScenarioPaymentForm({
  edited,
  today,
  onCancel,
  onSave,
}: {
  edited: EditedPayment;
  today: IsoDate;
  onCancel: () => void;
  onSave: (payment: ScenarioPayment) => void;
}) {
  const { kind, payment, target, replaces } = edited;
  const [name, setName] = useState(payment.name);
  const [text, setText] = useState(payment.amount === 0 ? '' : toDecimalString(Math.abs(payment.amount)));
  const [frequency, setFrequency] = useState(payment.frequency);
  const [date, setDate] = useState(payment.date);
  const [until, setUntil] = useState(payment.until ?? '');
  const [isSalary, setIsSalary] = useState(payment.isSalary);
  const [fromTarget, setFromTarget] = useState(payment.fromTarget);
  const [problem, setProblem] = useState<string | null>(null);
  const once = frequency === 'once';

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const amount = Math.abs(parseMoneyInput(text) ?? 0);
    if (name.trim() === '') {
      setProblem('Give it a name');
      return;
    }
    if (amount === 0) {
      setProblem('Enter an amount, such as 46 or 12.50');
      return;
    }
    if (!date) {
      setProblem('Choose a date');
      return;
    }
    if (once && date < today) {
      setProblem('Scenarios start from today, so choose a later date');
      return;
    }
    if (!once && until && until < date) {
      setProblem('It must end after the first payment');
      return;
    }
    onSave({
      ...payment,
      name: name.trim(),
      amount: kind === 'income' ? amount : -amount,
      frequency,
      date,
      until: once || !until ? null : until,
      isSalary,
      fromTarget,
    });
  };

  return (
    <form onSubmit={submit} aria-label="Scenario payment">
      <Flex vertical gap={16}>
        {replaces && !once && (
          <Muted small>Takes the place of your real {replaces.name} from the first payment below. Before then it stays as it is.</Muted>
        )}
        <FocusOnceOpen>
          <TextField
            label="Name"
            placeholder={kind === 'income' ? 'e.g. Salary' : 'e.g. Gym'}
            value={name}
            onChange={setName}
            maxLength={100}
          />
        </FocusOnceOpen>
        <TextField label="Amount" inputMode="decimal" placeholder="£0.00" value={text} onChange={setText} />
        {kind !== 'one-off' && (
          <Flex gap={12} wrap>
            <FrequencyField value={frequency} onChange={setFrequency} once={kind === 'income'} />
          </Flex>
        )}
        <Flex gap={12}>
          <TextField
            label={once ? 'Date' : 'First payment'}
            type="date"
            value={date}
            onChange={setDate}
            style={{ flex: 1, minWidth: 0 }}
            description={!once && payment.date < today ? `Only counts from today, ${formatDate(today)}` : undefined}
          />
          {!once && <TextField label="Ends (optional)" type="date" value={until} onChange={setUntil} style={{ flex: 1, minWidth: 0 }} />}
        </Flex>
        {kind === 'income' && (
          <SwitchField
            label="This is my salary"
            description="Pay days divide the budget into periods for auto budget"
            checked={isSalary}
            onChange={setIsSalary}
          />
        )}
        {target?.short && (
          <Muted small>
            Paid on top of the target, {describeTarget(target.rule)}. If the target already covers it, there’s no need to add it here.
          </Muted>
        )}
        {target && !target.short && (
          <SwitchField
            label="Pay it with what the target saves up"
            description={`The target is ${describeTarget(target.rule)}. Switched off, this is on top of it.`}
            checked={fromTarget}
            onChange={setFromTarget}
          />
        )}
        {problem && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {problem}
          </Typography.Text>
        )}
        <Flex gap={8} justify="end">
          <Button onClick={onCancel}>Cancel</Button>
          <Button type="primary" htmlType="submit">
            {kind === 'income' ? 'Save income' : 'Save payment'}
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
