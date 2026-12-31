import { Button, Flex, Typography } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { BankOptions } from './BankOptions.tsx';
import { DeleteTyped } from './DeleteTyped.tsx';
import { usePairPicker, type PairPickerProperties } from './usePairPicker.ts';

export function PairPicker({ typed, onDone }: PairPickerProperties) {
  const { options, keepTyped, removeTyped, isDeleting, setIsDeleting, ...choices } = usePairPicker({ typed, onDone });
  const { data: transactions } = options;
  return (
    <Flex vertical gap={16}>
      <Flex vertical gap={2}>
        <Typography.Text>
          You typed in <Amount value={typed.amount} /> to {typed.payee} on {formatDate(typed.date)}.
        </Typography.Text>
        <Muted small>Which of the bank’s transactions is it? The bank’s amount and date will be kept, with your payee and category.</Muted>
      </Flex>
      {options.isLoadingError && <LoadFailed what="the bank’s transactions" error={options.error} />}
      {options.isPending && <Loading />}
      {transactions?.length === 0 && (
        <Muted>
          None of the bank’s transactions from two weeks either side could be it yet. It pairs by itself when the bank’s arrives.
        </Muted>
      )}
      {transactions && transactions.length > 0 && <BankOptions transactions={transactions} {...choices} />}
      <Flex gap={8} wrap>
        <Button onClick={keepTyped}>Not from the bank</Button>
        <DeleteTyped typed={typed} removeTyped={removeTyped} isDeleting={isDeleting} setIsDeleting={setIsDeleting} />
      </Flex>
    </Flex>
  );
}
