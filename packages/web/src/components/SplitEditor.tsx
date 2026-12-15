import { toDecimalString, type Category, type CategoryGroup, type Split, type Transaction } from '@budget/core';
import { ActionIcon, Button, Group, Stack, Text, TextInput } from '@mantine/core';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useState, type FormEvent } from 'react';
import { money, parseMoneyInput } from '../format.ts';
import { CategorySelect } from './CategorySelect.tsx';

interface Line {
  categoryId: string | null;
  amount: string;
  payee: string;
}

interface Props {
  transaction: Transaction;
  groups: CategoryGroup[];
  categories: Category[];
  /** Called with the parts, or an empty list to undo the split. */
  onSave: (splits: Split[]) => void;
}

/** Divides a transaction between categories. Amounts are sizes; they take the transaction's sign. */
export function SplitEditor({ transaction, groups, categories, onSave }: Props) {
  const sign = transaction.amount < 0 ? -1 : 1;
  const [lines, setLines] = useState<Line[]>(() =>
    transaction.splits.length > 0
      ? transaction.splits.map((split) => ({ categoryId: split.categoryId, amount: toDecimalString(Math.abs(split.amount)), payee: split.payee }))
      : [
          {
            // A transfer can't be one part of a split, so the first part starts without it.
            categoryId: transaction.transferAccountId ? null : transaction.categoryId,
            amount: toDecimalString(Math.abs(transaction.amount)),
            payee: '',
          },
          { categoryId: null, amount: '', payee: '' },
        ],
  );
  const parsed = lines.map((line) => (line.amount.trim() === '' ? 0 : parseMoneyInput(line.amount)));
  const total = parsed.reduce<number>((sum, amount) => sum + Math.abs(amount ?? 0), 0);
  const left = Math.abs(transaction.amount) - total;
  const valid =
    lines.length >= 2 && left === 0 && lines.every((line, index) => line.categoryId !== null && parsed[index] !== null && parsed[index] !== 0);

  const change = (index: number, patch: Partial<Line>) =>
    setLines(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(
      lines.map((line, index) => ({
        categoryId: line.categoryId as string,
        amount: sign * Math.abs(parsed[index] as number),
        payee: line.payee.trim(),
      })),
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
              value={line.categoryId}
              groups={groups}
              categories={categories}
              onChange={(categoryId) => change(index, { categoryId })}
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
            onClick={() => setLines([...lines, { categoryId: null, amount: left > 0 ? toDecimalString(left) : '', payee: '' }])}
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
