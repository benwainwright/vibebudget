import { Flex, Segmented } from 'antd';
import { TextField } from '../../TextField/TextField.tsx';
import { SwitchField } from '../../SwitchField/SwitchField.tsx';
import type { useRecurringForm } from '../useRecurringForm.ts';

type RecurringAmountProperties = Readonly<
  Pick<ReturnType<typeof useRecurringForm>, 'direction' | 'setDirection' | 'amountText' | 'setAmountText' | 'isSalary' | 'setIsSalary'>
>;

export function RecurringAmount({ direction, setDirection, amountText, setAmountText, isSalary, setIsSalary }: RecurringAmountProperties) {
  return (
    <Flex gap={12} align="flex-end" wrap>
      <Segmented
        aria-label="Direction"
        value={direction}
        onChange={(value) => {
          setDirection(value as 'outflow' | 'inflow');
        }}
        options={[
          { value: 'outflow', label: 'Payment' },
          { value: 'inflow', label: 'Income' },
        ]}
      />
      <TextField label="Amount" placeholder="Not set" value={amountText} onChange={setAmountText} width={130} />
      {direction === 'inflow' && (
        <SwitchField
          label="This is my salary"
          description="Pay days divide your budget into periods for auto budget"
          checked={isSalary}
          onChange={setIsSalary}
        />
      )}
    </Flex>
  );
}
