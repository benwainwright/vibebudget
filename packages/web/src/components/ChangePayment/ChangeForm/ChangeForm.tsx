import { type ExpectedPayment, INCOME_CATEGORY_ID, toDecimalString, type PaymentChangeInput, type RecurringSummary } from '@budget/core';
import { parseMoneyInput } from '../../../lib/money-input.ts';
import { useState, type FormEvent } from 'react';
import { useCategories } from '../../../queries/use-queries.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { client } from '../../../api/client.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { SETTLING_AFFECTS } from '../../OverduePayment/settling-affects.ts';
import { updateUpcoming } from '../../../cache/home-lists.ts';
import { updateList } from '../../../cache/lists.ts';
import { Flex, Button, Typography } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { TextField } from '../../TextField/TextField.tsx';
import { formatDate, money } from '../../../lib/format.ts';
import { CategorySelect } from '../../CategorySelect/CategorySelect.tsx';
import { CloseOutlined, PlusOutlined } from '@ant-design/icons';
import { Amount } from '../../Amount/Amount.tsx';

interface Line {
  categoryId: string | null;
  amount: string;
}

export const isChanged = ({ date, due, amount, usual, splits }: ExpectedPayment) =>
  date !== due || amount !== usual.amount || splits.length > 0;

const sizeOf = (text: string) => {
  const parsed = parseMoneyInput(text);
  return parsed === null ? null : Math.abs(parsed);
};

export function ChangeForm({ payment, onDone }: { payment: ExpectedPayment; onDone: () => void }) {
  const { due, usual } = payment;
  const expected = payment.amount ?? usual.amount;
  const isComesIn = expected === null ? usual.isSalary || usual.categoryId === INCOME_CATEGORY_ID : expected > 0;
  const sign = isComesIn ? 1 : -1;
  const [first, ...others] = payment.splits;
  const [date, setDate] = useState(payment.date);
  const [amountText, setAmountText] = useState(payment.amount === null ? '' : toDecimalString(Math.abs(payment.amount)));
  const [restTo, setRestTo] = useState(first ? first.categoryId : usual.categoryId);
  const [lines, setLines] = useState<Line[]>(
    others.map((part) => ({ categoryId: part.categoryId, amount: toDecimalString(Math.abs(part.amount)) })),
  );
  const categories = useCategories();
  const picker = { hideLabel: false, groups: categories.data?.groups ?? [], categories: categories.data?.categories ?? [] };

  const save = useOptimistic({
    mutationFn: (change: PaymentChangeInput | null) => {
      const parameter = { id: payment.recurringId, due };
      const request = client.recurring[':id'].changes[':due'];
      return change ? unwrap(request.$put({ param: parameter, json: change })) : unwrap(request.$delete({ param: parameter }));
    },
    affects: SETTLING_AFFECTS,
    update: (queryClient, change) => {
      const changed = { ...payment, ...(change ?? { date: due, amount: usual.amount, splits: [] }) };
      updateUpcoming(queryClient, (other) => (other.recurringId === payment.recurringId && other.due === due ? changed : other));
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) =>
          list.map((series) =>
            series.id === payment.recurringId && series.next?.due === due ? { ...series, nextDue: changed.date, next: changed } : series,
          ),
      });
    },
  });

  const isBlank = amountText.trim() === '';
  const size = isBlank ? null : sizeOf(amountText);
  const sizes = lines.map((line) => sizeOf(line.amount));
  const parts = sizes.reduce<number>((sum, part) => sum + (part ?? 0), 0);
  const rest = (size ?? 0) - parts;
  const isSplit = lines.length > 0;
  const isValid =
    date !== '' &&
    (isBlank || Boolean(size)) &&
    (!isSplit || (rest > 0 && restTo !== null && lines.every((line, index) => line.categoryId !== null && sizes.at(index))));
  const onTop = usual.amount !== null && size === Math.abs(usual.amount) && parts > 0 ? size + parts : null;

  const change = (index: number, patch: Partial<Line>) => {
    setLines(lines.map((line, position) => (position === index ? { ...line, ...patch } : line)));
  };

  const finish = (next: PaymentChangeInput | null) => {
    onDone();
    if (next !== null || isChanged(payment)) save.mutate(next);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const amount = size === null ? null : sign * size;
    if (date === due && amount === usual.amount && !isSplit) {
      finish(null);
      return;
    }
    finish({
      date,
      amount,
      splits: isSplit
        ? [
            { categoryId: restTo as string, amount: sign * rest },
            ...lines.map((line, index) => ({ categoryId: line.categoryId as string, amount: sign * (sizes.at(index) as number) })),
          ]
        : [],
    });
  };

  return (
    <form onSubmit={submit} aria-label="Change this payment">
      <Flex vertical gap={16}>
        <Muted>Only this payment changes. Later ones stay as scheduled.</Muted>
        <Flex gap={12}>
          <TextField
            label="Date"
            type="date"
            value={date}
            onChange={setDate}
            style={{ flex: 1, minWidth: 0 }}
            description={date === due ? undefined : `Usually ${formatDate(due)}`}
          />
          <TextField
            label={isComesIn ? 'Amount in' : 'Amount out'}
            inputMode="decimal"
            placeholder="Any amount"
            value={amountText}
            onChange={setAmountText}
            style={{ flex: 1, minWidth: 0 }}
            error={!isBlank && size === null ? 'Not a number' : undefined}
          />
        </Flex>
        {lines.map((line, index) => (
          <Flex key={index} vertical gap={8} className="sheet-part" data-testid={`part-${String(index)}`}>
            <CategorySelect
              {...picker}
              label={`Part ${String(index + 1)} goes to`}
              value={line.categoryId}
              onChange={(categoryId) => {
                change(index, { categoryId });
              }}
            />
            <Flex gap={8} align="flex-end">
              <TextField
                label={`Part ${String(index + 1)} amount`}
                inputMode="decimal"
                value={line.amount}
                onChange={(amount) => {
                  change(index, { amount });
                }}
                style={{ flex: 1 }}
                error={line.amount.trim() !== '' && sizes.at(index) === null ? 'Not a number' : undefined}
              />
              <Button
                icon={<CloseOutlined aria-hidden />}
                aria-label={`Remove part ${String(index + 1)}`}
                onClick={() => {
                  setLines(lines.filter((_item, position) => position !== index));
                }}
              />
            </Flex>
          </Flex>
        ))}
        {onTop !== null && (
          <Button
            block
            style={{ height: 'auto', whiteSpace: 'normal' }}
            onClick={() => {
              setAmountText(toDecimalString(onTop));
            }}
          >
            On top of the usual: make it {money(onTop)}
          </Button>
        )}
        {isSplit && (
          <Flex vertical gap={4} className="sheet-part" data-testid="rest">
            <CategorySelect {...picker} label="The rest goes to" value={restTo} onChange={setRestTo} />
            <Typography.Text>
              {isBlank ? (
                <Typography.Text type="danger">Enter the whole amount to split it</Typography.Text>
              ) : rest <= 0 ? (
                <Typography.Text type="danger">The parts leave nothing for the rest</Typography.Text>
              ) : (
                <Amount value={sign * rest} strong />
              )}
            </Typography.Text>
            <Muted small>If it comes to a different amount, the difference goes here.</Muted>
          </Flex>
        )}
        <Button
          block
          icon={<PlusOutlined aria-hidden />}
          onClick={() => {
            setLines([...lines, { categoryId: null, amount: '' }]);
          }}
        >
          {isSplit ? 'Add another part' : 'Split it'}
        </Button>
        <Button block type="primary" size="large" htmlType="submit" disabled={!isValid}>
          Save for this payment
        </Button>
        {isChanged(payment) && (
          <Button
            block
            type="text"
            onClick={() => {
              finish(null);
            }}
          >
            Put back as scheduled
          </Button>
        )}
      </Flex>
    </form>
  );
}
