import { toDecimalString, type Account, type Category, type CategoryGroup, type Split, type Transaction } from '@budget/core';
import { ActionIcon, Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { money, parseMoneyInput } from '../format.ts';
import { CategorySelect, fromChoice, toChoice } from './CategorySelect.tsx';

interface Line {
  /** A category, or "transfer:<account>" for a part that moves money to another account. */
  choice: string | null;
  amount: string;
  payee: string;
}

interface Props {
  transaction: Transaction;
  groups: CategoryGroup[];
  categories: Category[];
  /** Accounts a part can be a transfer to or from. */
  transferAccounts: Account[];
  /** Called with the parts, or an empty list to undo the split. */
  onSave: (splits: Split[]) => void;
}

/** Divides a transaction between categories. Amounts are sizes; they take the transaction's sign. */
export function SplitEditor({ transaction, groups, categories, transferAccounts, onSave }: Props) {
  const sign = transaction.amount < 0 ? -1 : 1;
  const [lines, setLines] = useState<Line[]>(() =>
    transaction.splits.length > 0
      ? transaction.splits.map((split) => ({
          choice: toChoice(split.categoryId, split.transferAccountId),
          amount: toDecimalString(Math.abs(split.amount)),
          payee: split.payee,
        }))
      : [
          {
            choice: toChoice(transaction.categoryId, transaction.transferAccountId),
            amount: toDecimalString(Math.abs(transaction.amount)),
            payee: '',
          },
          { choice: null, amount: '', payee: '' },
        ],
  );
  const parsed = lines.map((line) => (line.amount.trim() === '' ? 0 : parseMoneyInput(line.amount)));
  const total = parsed.reduce<number>((sum, amount) => sum + Math.abs(amount ?? 0), 0);
  const left = Math.abs(transaction.amount) - total;
  const valid =
    lines.length >= 2 && left === 0 && lines.every((line, index) => line.choice !== null && parsed[index] !== null && parsed[index] !== 0);

  const change = (index: number, patch: Partial<Line>) =>
    setLines(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(
      lines.map((line, index) => {
        const { categoryId, transferAccountId } = fromChoice(line.choice);
        return {
          categoryId: categoryId as string,
          transferAccountId,
          amount: sign * Math.abs(parsed[index] as number),
          payee: line.payee.trim(),
        };
      }),
    );
  };

  return (
    <form onSubmit={submit} aria-label="Split">
      <Stack>
        <Text size="sm">
          {transaction.payee}: {money(transaction.amount)}
        </Text>
        {lines.map((line, index) => (
          <Group key={index} align="end" gap="xs" data-testid={`split-${index}`}>
            <TextInput
              label={`Payee ${index + 1}`}
              placeholder={transaction.payee}
              value={line.payee}
              size="xs"
              w={140}
              onChange={(event) => change(index, { payee: event.currentTarget.value })}
            />
            <CategorySelect
              label={`Category ${index + 1}`}
              hideLabel={false}
              value={line.choice}
              groups={groups}
              categories={categories}
              transferAccounts={transferAccounts}
              onChange={(choice) => change(index, { choice })}
            />
            <TextInput
              label={`Amount ${index + 1}`}
              value={line.amount}
              inputMode="decimal"
              size="xs"
              w={110}
              error={parsed[index] === null}
              onChange={(event) => change(index, { amount: event.currentTarget.value })}
            />
            <ActionIcon
              variant="subtle"
              color="gray"
              mb={4}
              aria-label={`Remove part ${index + 1}`}
              disabled={lines.length <= 2}
              onClick={() => setLines(lines.filter((_, position) => position !== index))}
            >
              <IconX size={16} />
            </ActionIcon>
          </Group>
        ))}
        <Group justify="space-between">
          <Button
            variant="default"
            size="xs"
            leftSection={<IconPlus size={14} />}
            onClick={() => setLines([...lines, { choice: null, amount: left > 0 ? toDecimalString(left) : '', payee: '' }])}
          >
            Add part
          </Button>
          <Text size="sm" c={left === 0 ? 'teal' : 'red'} data-testid="split-left">
            {left === 0 ? 'All allocated' : left > 0 ? `${money(left)} left to allocate` : `${money(-left)} too much`}
          </Text>
        </Group>
        <Group justify="end">
          {transaction.splits.length > 0 && (
            <Button variant="subtle" color="gray" onClick={() => onSave([])}>
              Undo split
            </Button>
          )}
          <Button type="submit" disabled={!valid}>
            Save split
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
