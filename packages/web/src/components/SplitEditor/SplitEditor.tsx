import { type Transaction, type CategoryGroup, type Category, type Account, type Split, toDecimalString } from '@budget/core';
import { useState, type FormEvent } from 'react';
import { toChoice, fromChoice } from '../CategorySelect/category-options.tsx';
import { parseMoneyInput } from '../../lib/money-input.ts';
import { Flex, Typography, Button } from 'antd';
import { money } from '../../lib/format.ts';
import { PayeeField } from '../PayeeField/PayeeField.tsx';
import { CategorySelect } from '../CategorySelect/CategorySelect.tsx';
import { TextField } from '../TextField/TextField.tsx';
import { CloseOutlined, PlusOutlined } from '@ant-design/icons';

interface Line {
  choice: string | null;
  amount: string;
  payee: string;
}

interface Properties {
  transaction: Transaction;
  groups: CategoryGroup[];
  categories: Category[];
  transferAccounts: Account[];
  onSave: (splits: Split[]) => void;
}

export function SplitEditor({ transaction, groups, categories, transferAccounts, onSave }: Properties) {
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
  const isValid =
    lines.length >= 2 &&
    left === 0 &&
    lines.every((line, index) => line.choice !== null && parsed.at(index) !== null && parsed.at(index) !== 0);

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
          amount: sign * Math.abs(parsed.at(index) as number),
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
              error={parsed.at(index) === null ? 'Not a number' : undefined}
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
                setLines(lines.filter((_item, position) => position !== index));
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
          <Button type="primary" htmlType="submit" disabled={!isValid}>
            Save split
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}
