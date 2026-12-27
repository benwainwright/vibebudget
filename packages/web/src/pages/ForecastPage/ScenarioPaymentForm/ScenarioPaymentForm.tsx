import type {
  IsoDate,
  Month,
  RecurringTransaction,
  ScenarioPayment,
  TargetRule,
} from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { FromTarget } from './FromTarget.tsx';
import { PaymentAmount } from './PaymentAmount.tsx';
import { PaymentDates } from './PaymentDates.tsx';
import { PaymentName } from './PaymentName.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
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

export function ScenarioPaymentForm({
  edited,
  today,
  onCancel,
  onSave,
}: ScenarioPaymentFormProperties) {
  const form = useScenarioPaymentForm({ edited, today, onSave });
  const { kind, replaces, isOnce } = form;
  return (
    <form onSubmit={form.submit} aria-label="Scenario payment">
      <Flex vertical gap={16}>
        {replaces && !isOnce && (
          <Muted small>
            Takes the place of your real {replaces.name} from the first payment below. Before then
            it stays as it is.
          </Muted>
        )}
        <PaymentName {...form} />
        <PaymentAmount {...form} />
        <PaymentDates {...form} />
        {kind === 'income' && (
          <SwitchField
            label="This is my salary"
            description="Pay days divide the budget into periods for auto budget"
            checked={form.isSalary}
            onChange={form.setIsSalary}
          />
        )}
        <FromTarget {...form} />
        <FormButtons save={edited.payment.name === '' ? 'Add' : 'Save'} onCancel={onCancel} />
      </Flex>
    </form>
  );
}
