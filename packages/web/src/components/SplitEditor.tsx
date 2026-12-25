import { toDecimalString, type Account, type Category, type CategoryGroup, type Split, type Transaction } from '@budget/core';
import { CloseOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { useState, type FormEvent } from 'react';
import { money, parseMoneyInput } from '../format.ts';
import { TextField } from '../ui.tsx';
import { PayeeField } from './PayeeField.tsx';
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

  const change = (index: number, patch: Partial<Line>) => {
    setLines(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave(
      lines.map((line, index) => {
        const { categoryId, transferAccountId } = fromChoice(line.choice);
        return {
          categoryId: categoryId as string,
          transferAccountId,
          amount: sign * Math.abs(parsed[index] as number),
          // A transfer is named by its other account, so it has no payee of its own.
          payee: transferAccountId ? '' : line.payee.trim(),
        };
      }),
    );
  };

  return (
    <form onSubmit={submit} aria-label="Split">
      <Flex vertical gap={16}>
        <Typography.Text>
          {transaction.payee}: {money(transaction.amount)}
        </Typography.Text>
        {lines.map((line, index) => (
          <Flex key={index} align="flex-end" gap={8} wrap data-testid={`split-${String(index)}`}>
            {fromChoice(line.choice).transferAccountId === null && (
              <PayeeField
                label={`Payee ${String(index + 1)}`}
                placeholder={transaction.payee}
                value={line.payee}
                width={140}
                onChange={(payee) => {
                  change(index, { payee });
                }}
              />
            )}
            <div style={{ flex: 1, minWidth: 180 }}>
              <CategorySelect
                label={`Category ${String(index + 1)}`}
                hideLabel={false}
                value={line.choice}
                groups={groups}
                categories={categories}
                transferAccounts={transferAccounts}
                onChange={(choice) => {
                  change(index, { choice });
                }}
              />
            </div>
            <TextField
              label={`Amount ${String(index + 1)}`}
              value={line.amount}
              inputMode="decimal"
              width={110}
              error={parsed[index] === null ? 'Not a number' : undefined}
              onChange={(amount) => {
                change(index, { amount });
              }}
            />
            <Button
              type="text"
              icon={<CloseOutlined aria-hidden />}
              aria-label={`Remove part ${String(index + 1)}`}
              disabled={lines.length <= 2}
              onClick={() => {
                setLines(lines.filter((_, position) => position !== index));
              }}
            />
          </Flex>
        ))}
        <Flex justify="space-between" align="center">
          <Button
            size="small"
            icon={<PlusOutlined aria-hidden />}
            onClick={() => {
              setLines([...lines, { choice: null, amount: left > 0 ? toDecimalString(left) : '', payee: '' }]);
            }}
          >
            Add part
          </Button>
          <Typography.Text type={left === 0 ? 'success' : 'danger'} data-testid="split-left">
            {left === 0 ? 'All allocated' : left > 0 ? `${money(left)} left to allocate` : `${money(-left)} too much`}
          </Typography.Text>
        </Flex>
        <Flex justify="end" gap={8}>
          {transaction.splits.length > 0 && (
            <Button
              type="text"
              onClick={() => {
                onSave([]);
              }}
            >
              Undo split
            </Button>
          )}
          <Button type="primary" htmlType="submit" disabled={!valid}>
            Save split
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
