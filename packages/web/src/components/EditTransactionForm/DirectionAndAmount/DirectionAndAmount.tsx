import { Flex, Segmented } from 'antd';
import { TextField } from '../../TextField/TextField.tsx';
import type { useEditTransactionForm } from '../useEditTransactionForm.ts';

type DirectionAndAmountProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'direction' | 'isSplit' | 'setDirection' | 'amount' | 'setAmount'>
>;

export function DirectionAndAmount({ direction, isSplit, setDirection, amount, setAmount }: DirectionAndAmountProperties) {
  return (
    <Flex gap={12} align="flex-end">
      <Segmented
        aria-label="Direction"
        value={direction}
        disabled={isSplit}
        onChange={(value) => {
          setDirection(value as 'outflow' | 'inflow');
        }}
        options={[
          { value: 'outflow', label: 'Outflow' },
          { value: 'inflow', label: 'Inflow' },
        ]}
      />
      <TextField label="Amount" value={amount} disabled={isSplit} onChange={setAmount} width={140} />
    </Flex>
  );
}
