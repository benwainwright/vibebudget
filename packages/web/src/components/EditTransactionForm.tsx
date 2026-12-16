import { SPLIT_CATEGORY_ID, toDecimalString, type Account, type Transaction } from '@budget/core';
import { Button, Group, SegmentedControl, Stack, Text, TextInput } from '@mantine/core';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../api.ts';
import { adjustBalance, updateTransactions } from '../cache.ts';
import { parseMoneyInput } from '../format.ts';
import { notifyError } from '../notify.ts';
import { useOptimistic } from '../queries.ts';

export interface TransactionChanges {
  date: string;
  payee: string;
  memo: string;
  amount: number;
}

/** Changes a transaction's date, payee, amount and memo. Its category is changed in the list. */
export function EditTransactionForm({ transaction, accounts, onDone }: { transaction: Transaction; accounts: Account[]; onDone: () => void }) {
  const [date, setDate] = useState(transaction.date);
  const [payee, setPayee] = useState(transaction.payee);
  const [memo, setMemo] = useState(transaction.memo);
  const [direction, setDirection] = useState<'outflow' | 'inflow'>(transaction.amount < 0 ? 'outflow' : 'inflow');
  const [amount, setAmount] = useState(toDecimalString(Math.abs(transaction.amount)));
  const split = transaction.categoryId === SPLIT_CATEGORY_ID;
  const other = transaction.transferAccountId ? accounts.find((account) => account.id === transaction.transferAccountId) : undefined;
  const save = useOptimistic({
    mutationFn: (changes: TransactionChanges) =>
      unwrap(client.transactions[':id'].$patch({ param: { id: transaction.id }, json: changes })),
    // A transfer's other side follows, in another account.
    affects: [['transactions'], ['accounts'], ['budget'], ['recurring']],
    update: (queryClient, changes) => {
      updateTransactions(queryClient, (row) => (row.id === transaction.id ? { ...row, ...changes } : row));
      adjustBalance(queryClient, transaction.accountId, changes.amount - transaction.amount);
    },
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseMoneyInput(amount);
    if (parsed === null || parsed === 0) {
      notifyError(new Error('Enter an amount, like 12.50'));
      return;
    }
    const signed = direction === 'outflow' ? -Math.abs(parsed) : Math.abs(parsed);
    save.mutate({ date, payee: payee.trim(), memo: memo.trim(), amount: signed });
    onDone();
  };

  return (
    <form onSubmit={submit} aria-label="Edit transaction">
      <Stack>
        <Group grow align="start">
          <TextInput label="Date" type="date" value={date} onChange={(event) => setDate(event.currentTarget.value)} required />
          <TextInput label="Payee" value={payee} onChange={(event) => setPayee(event.currentTarget.value)} />
        </Group>
        <Group align="end">
          <SegmentedControl
            aria-label="Direction"
            value={direction}
            disabled={split}
            onChange={(value) => setDirection(value as 'outflow' | 'inflow')}
            data={[
              { value: 'outflow', label: 'Outflow' },
              { value: 'inflow', label: 'Inflow' },
            ]}
          />
          <TextInput label="Amount" value={amount} disabled={split} onChange={(event) => setAmount(event.currentTarget.value)} w={140} />
        </Group>
        {split && (
          <Text size="xs" c="dimmed">
            Undo the split to change the amount, so the parts still add up.
          </Text>
        )}
        {other && (
          <Text size="xs" c="dimmed">
            A transfer: its other side in {other.name} changes to match, unless it came from the bank.
          </Text>
        )}
        <TextInput label="Memo" value={memo} onChange={(event) => setMemo(event.currentTarget.value)} />
        <Group justify="end">
          <Button type="submit">Save</Button>
        </Group>
      </Stack>
    </form>
  );
}
