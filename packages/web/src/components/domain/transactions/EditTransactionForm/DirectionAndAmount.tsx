import { MoneyField } from '#src/components/domain/money/MoneyField.tsx';
import { DirectionField } from '#src/components/domain/transactions/DirectionField.tsx';
import { Flex } from 'antd';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type DirectionAndAmountProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'direction' | 'isSplit' | 'setDirection' | 'amount' | 'setAmount' | 'problems' | 'show'>
>;

export function DirectionAndAmount({ direction, isSplit, setDirection, amount, setAmount, problems, show }: DirectionAndAmountProperties) {
  return (
    <Flex vertical gap={16}>
      <DirectionField value={direction} onChange={setDirection} disabled={isSplit} />
      <MoneyField label="Amount" value={amount} disabled={isSplit} onChange={setAmount} error={show(problems.amount)} />
    </Flex>
  );
}
