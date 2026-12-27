import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { Flex, Segmented } from 'antd';
import { SalarySwitch } from './SalarySwitch.tsx';
import type { useRecurringForm } from './useRecurringForm.ts';

type RecurringAmountProperties = Readonly<
  Pick<
    ReturnType<typeof useRecurringForm>,
    | 'direction'
    | 'setDirection'
    | 'amountText'
    | 'setAmountText'
    | 'isSalary'
    | 'setIsSalary'
    | 'problems'
    | 'show'
  >
>;

export function RecurringAmount({ problems, show, ...fields }: RecurringAmountProperties) {
  return (
    <Flex gap={12} align="flex-start" wrap>
      <Segmented<'outflow' | 'inflow'>
        aria-label="Paid out or in"
        value={fields.direction}
        onChange={(value) => {
          fields.setDirection(value);
        }}
        options={[
          { value: 'outflow', label: 'Paid out' },
          { value: 'inflow', label: 'Paid in' },
        ]}
      />
      <MoneyField
        label="Amount"
        optional
        placeholder="Any amount"
        value={fields.amountText}
        onChange={fields.setAmountText}
        error={show(problems.amount)}
        width={160}
      />
      {fields.direction === 'inflow' && (
        <SalarySwitch isSalary={fields.isSalary} setIsSalary={fields.setIsSalary} />
      )}
    </Flex>
  );
}
