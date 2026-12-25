import { FromTarget } from './FromTarget/FromTarget.tsx';
import { PaymentDates } from './PaymentDates/PaymentDates.tsx';
import { PaymentName } from './PaymentName/PaymentName.tsx';
import { type ScenarioPayment, type RecurringTransaction, type Month, type TargetRule, type IsoDate } from '@budget/core';

import { Flex, Typography, Button } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';

import { TextField } from '../../../components/TextField/TextField.tsx';
import { FrequencyField } from '../../../components/FrequencyField/FrequencyField.tsx';

import { SwitchField } from '../../../components/SwitchField/SwitchField.tsx';

import { useScenarioPaymentForm } from './useScenarioPaymentForm.ts';

export interface EditedPayment {
  kind: 'income' | 'recurring' | 'one-off';
  payment: ScenarioPayment;
  replaces: RecurringTransaction | null;
  month: Month | null;
  target: { readonly rule: TargetRule; readonly short: boolean } | null;
}

export interface ScenarioPaymentFormProperties {
  readonly edited: EditedPayment;
  readonly today: IsoDate;
  readonly onCancel: () => void;
  readonly onSave: (payment: ScenarioPayment) => void;
}

export function ScenarioPaymentForm({ edited, today, onCancel, onSave }: ScenarioPaymentFormProperties) {
  const {
    kind,
    payment,
    target,
    replaces,
    name,
    setName,
    text,
    setText,
    frequency,
    setFrequency,
    date,
    setDate,
    until,
    setUntil,
    isSalary,
    setIsSalary,
    fromTarget,
    setFromTarget,
    problem,
    isOnce,
    submit,
  } = useScenarioPaymentForm({ edited, today, onSave });

  return (
    <form onSubmit={submit} aria-label="Scenario payment">
      <Flex vertical gap={16}>
        {replaces && !isOnce && (
          <Muted small>Takes the place of your real {replaces.name} from the first payment below. Before then it stays as it is.</Muted>
        )}
        <PaymentName kind={kind} name={name} setName={setName} />
        <TextField label="Amount" inputMode="decimal" placeholder="£0.00" value={text} onChange={setText} />
        {kind !== 'one-off' && (
          <Flex gap={12} wrap>
            <FrequencyField value={frequency} onChange={setFrequency} once={kind === 'income'} />
          </Flex>
        )}
        <PaymentDates isOnce={isOnce} date={date} setDate={setDate} payment={payment} until={until} setUntil={setUntil} today={today} />
        {kind === 'income' && (
          <SwitchField
            label="This is my salary"
            description="Pay days divide the budget into periods for auto budget"
            checked={isSalary}
            onChange={setIsSalary}
          />
        )}
        <FromTarget target={target} fromTarget={fromTarget} setFromTarget={setFromTarget} />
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
