import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { DirectionField } from '#src/components/domain/transactions/DirectionField.tsx';
import { SalarySwitch } from './SalarySwitch.tsx';
import type { useRecurringForm } from './useRecurringForm.ts';

type RecurringAmountProperties = Readonly<
  Pick<
    ReturnType<typeof useRecurringForm>,
    'direction' | 'setDirection' | 'amountText' | 'setAmountText' | 'isSalary' | 'setIsSalary' | 'problems' | 'show'
  >
>;

export function RecurringAmount({ problems, show, ...fields }: RecurringAmountProperties) {
  return (
    <>
      <DirectionField value={fields.direction} onChange={fields.setDirection} />
      <MoneyField
        label="Amount"
        optional
        placeholder="Any amount"
        value={fields.amountText}
        onChange={fields.setAmountText}
        error={show(problems.amount)}
      />
      {fields.direction === 'inflow' && <SalarySwitch isSalary={fields.isSalary} setIsSalary={fields.setIsSalary} />}
    </>
  );
}
