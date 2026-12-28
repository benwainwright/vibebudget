import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { DirectionField } from '#src/components/domain/transactions/DirectionField.tsx';
import { Flex } from 'antd';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type DirectionAndAmountProperties = Readonly<
  Pick<
    ReturnType<typeof useEditTransactionForm>,
    'direction' | 'isAmountFixed' | 'setDirection' | 'amount' | 'setAmount' | 'problems' | 'show'
  >
>;

export function DirectionAndAmount({
  direction,
  isAmountFixed,
  setDirection,
  amount,
  setAmount,
  problems,
  show,
}: DirectionAndAmountProperties) {
  return (
    <Flex vertical gap={16}>
      <DirectionField value={direction} onChange={setDirection} disabled={isAmountFixed} />
      <MoneyField label="Amount" value={amount} disabled={isAmountFixed} onChange={setAmount} error={show(problems.amount)} />
    </Flex>
  );
}
