import { Flex, Segmented } from 'antd';
import { TextField } from '#src/components/TextField.tsx';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type DirectionAndAmountProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'direction' | 'isSplit' | 'setDirection' | 'amount' | 'setAmount'>
>;

export function DirectionAndAmount({ direction, isSplit, setDirection, amount, setAmount }: DirectionAndAmountProperties) {
  return (
    <Flex vertical gap={16}>
      <Segmented<'outflow' | 'inflow'>
        block
        aria-label="Money in or out"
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
      <TextField label="Amount" value={amount} disabled={isSplit} onChange={setAmount} inputMode="decimal" />
    </Flex>
  );
}
