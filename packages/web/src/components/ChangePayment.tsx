import { INCOME_CATEGORY_ID, toDecimalString, type ExpectedPayment, type PaymentChangeInput, type RecurringSummary } from '@budget/core';
import { CloseOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { useState, type FormEvent, type ReactNode } from 'react';
import { client, unwrap } from '../api.ts';
import { updateList, updateUpcoming } from '../cache.ts';
import { formatDate, money, parseMoneyInput } from '../format.ts';
import { categoryName } from '../labels.ts';
import { useCategories, useOptimistic } from '../queries.ts';
import { Amount, Muted, TextField } from '../ui.tsx';
import { CategorySelect } from './CategorySelect.tsx';
import { SETTLING_AFFECTS } from './OverduePayment.tsx';
import { SlideIn } from './SlideIn.tsx';

interface Line {
  categoryId: string | null;
  amount: string;
}

/** True when you've changed the payment from what its schedule says. */
const isChanged = ({ date, due, amount, usual, splits }: ExpectedPayment) => date !== due || amount !== usual.amount || splits.length > 0;

/** What you changed about a payment, in a line under it. Nothing for one that's as scheduled. */
export function ChangedNote({ payment }: { payment: ExpectedPayment }) {
  const categories = useCategories();
  const { date, due, amount, usual, splits } = payment;
  if (!isChanged(payment)) return null;
  const was = [
    ...(date === due ? [] : [formatDate(due)]),
    ...(amount === usual.amount ? [] : [usual.amount === null ? 'any amount' : money(usual.amount)]),
  ];
  const parts = splits.map((part) => `${money(part.amount)} to ${categoryName(part.categoryId, categories.data?.categories ?? [])}`);
  return (
    <Muted small>
      Just this once
      {was.length > 0 && `, usually ${was.join(' and ')}`}
      {parts.length > 0 && `: ${parts.join(', ')}`}
    </Muted>
  );
}

/** The size of what's typed, or null when it isn't an amount. */
const sizeOf = (text: string) => {
  const parsed = parseMoneyInput(text);
  return parsed === null ? null : Math.abs(parsed);
};

/** Changes when one payment is expected, for how much, and how it's split. */
function ChangeForm({ payment, onDone }: { payment: ExpectedPayment; onDone: () => void }) {
  const { due, usual } = payment;
  const expected = payment.amount ?? usual.amount;
  const comesIn = expected === null ? usual.isSalary || usual.categoryId === INCOME_CATEGORY_ID : expected > 0;
  const sign = comesIn ? 1 : -1;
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
    // Null puts it back to what the schedule says.
    mutationFn: (change: PaymentChangeInput | null) => {
      const param = { id: payment.recurringId, due };
      const request = client.recurring[':id'].changes[':due'];
      return change ? unwrap(request.$put({ param, json: change })) : unwrap(request.$delete({ param }));
    },
    affects: SETTLING_AFFECTS,
    update: (queryClient, change) => {
      const changed = { ...payment, ...(change ?? { date: due, amount: usual.amount, splits: [] }) };
      updateUpcoming(queryClient, (other) => (other.recurringId === payment.recurringId && other.due === due ? changed : other));
      updateList<RecurringSummary>(queryClient, ['recurring'], (list) =>
        list.map((series) =>
          series.id === payment.recurringId && series.next?.due === due ? { ...series, nextDue: changed.date, next: changed } : series,
        ),
      );
    },
  });

  const blank = amountText.trim() === '';
  const size = blank ? null : sizeOf(amountText);
  const sizes = lines.map((line) => sizeOf(line.amount));
  const parts = sizes.reduce<number>((sum, part) => sum + (part ?? 0), 0);
  const rest = (size ?? 0) - parts;
  const split = lines.length > 0;
  const valid =
    date !== '' &&
    (blank || Boolean(size)) &&
    (!split || (rest > 0 && restTo !== null && lines.every((line, index) => line.categoryId !== null && sizes[index])));
  // Money on top of the usual, such as expenses paid with your salary, makes the payment that much more.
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
    if (date === due && amount === usual.amount && !split) {
      finish(null);
      return;
    }
    finish({
      date,
      amount,
      splits: split
        ? [
            { categoryId: restTo as string, amount: sign * rest },
            ...lines.map((line, index) => ({ categoryId: line.categoryId as string, amount: sign * (sizes[index] as number) })),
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
            label={comesIn ? 'Amount in' : 'Amount out'}
            inputMode="decimal"
            placeholder="Any amount"
            value={amountText}
            onChange={setAmountText}
            style={{ flex: 1, minWidth: 0 }}
            error={!blank && size === null ? 'Not a number' : undefined}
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
                error={line.amount.trim() !== '' && sizes[index] === null ? 'Not a number' : undefined}
              />
              <Button
                icon={<CloseOutlined aria-hidden />}
                aria-label={`Remove part ${String(index + 1)}`}
                onClick={() => {
                  setLines(lines.filter((_, position) => position !== index));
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
        {split && (
          <Flex vertical gap={4} className="sheet-part" data-testid="rest">
            <CategorySelect {...picker} label="The rest goes to" value={restTo} onChange={setRestTo} />
            <Typography.Text>
              {blank ? (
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
          {split ? 'Add another part' : 'Split it'}
        </Button>
        <Button block type="primary" size="large" htmlType="submit" disabled={!valid}>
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

/** Beside a payment that's coming up: opens a sheet to change just that one. */
export function ChangePayment({ payment, icon = <EditOutlined aria-hidden /> }: { payment: ExpectedPayment; icon?: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="text"
        className="row-action"
        icon={icon}
        title="Change just this payment"
        aria-label={`Change ${payment.name}, due ${formatDate(payment.date)}`}
        onClick={() => {
          setOpen(true);
        }}
      />
      <SlideIn
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={`Change ${payment.name}`}
      >
        <ChangeForm
          payment={payment}
          onDone={() => {
            setOpen(false);
          }}
        />
      </SlideIn>
    </>
  );
}
