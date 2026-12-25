import { Button, Flex, Popconfirm, Typography } from 'antd';
import { formatDate } from '../../../lib/format.ts';
import { Amount } from '../../Amount/Amount.tsx';
import { Loading } from '../../Loading/Loading.tsx';
import { Muted } from '../../Muted/Muted.tsx';
import { BankOptions } from './BankOptions/BankOptions.tsx';
import { PendingOptions } from './PendingOptions/PendingOptions.tsx';
import { usePairPicker, type PairPickerProperties } from './usePairPicker.ts';

export function PairPicker({ typed, onDone }: PairPickerProperties) {
  const { options, pending, keepTyped, removeTyped, ...choices } = usePairPicker({ typed, onDone });
  const { data: transactions } = options;
  return (
    <Flex vertical gap={16}>
      <Flex vertical gap={2}>
        <Typography.Text>
          You typed in <Amount value={typed.amount} /> to {typed.payee} on {formatDate(typed.date)}.
        </Typography.Text>
        <Muted small>Which of the bank’s transactions is it? The bank’s amount and date will be kept, with your payee and category.</Muted>
      </Flex>
      {pending.length > 0 && <PendingOptions pending={pending} {...choices} />}
      {options.isPending && <Loading />}
      {transactions?.length === 0 && pending.length === 0 && (
        <Muted>
          None of the bank’s transactions from two weeks either side could be it yet. It pairs by itself when the bank’s arrives.
        </Muted>
      )}
      {transactions && transactions.length > 0 && <BankOptions transactions={transactions} {...choices} />}
      <Flex gap={8} wrap>
        <Button onClick={keepTyped}>Not from the bank</Button>
        <Popconfirm title="Delete this transaction?" okText="Delete" okButtonProps={{ danger: true }} onConfirm={removeTyped}>
          <Button danger>Delete</Button>
        </Popconfirm>
      </Flex>
    </Flex>
  );
}
