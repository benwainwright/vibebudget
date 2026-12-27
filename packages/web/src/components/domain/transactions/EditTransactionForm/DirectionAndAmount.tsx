import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { Flex, Segmented } from 'antd';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type DirectionAndAmountProperties = Readonly<
  Pick<
    ReturnType<typeof useEditTransactionForm>,
    'direction' | 'isSplit' | 'setDirection' | 'amount' | 'setAmount' | 'problems' | 'show'
  >
>;

export function DirectionAndAmount({
  direction,
  isSplit,
  setDirection,
  amount,
  setAmount,
  problems,
  show,
}: DirectionAndAmountProperties) {
  return (
    <Flex vertical gap={16}>
      <Segmented<'outflow' | 'inflow'>
        block
        aria-label="Paid out or in"
        value={direction}
        disabled={isSplit}
        onChange={(value) => {
          setDirection(value);
        }}
        options={[
          { value: 'outflow', label: 'Paid out' },
          { value: 'inflow', label: 'Paid in' },
        ]}
      />
      <MoneyField
        label="Amount"
        value={amount}
        disabled={isSplit}
        onChange={setAmount}
        error={show(problems.amount)}
      />
    </Flex>
  );
}
