import { INCOME_CATEGORY_ID, toDecimalString, type PaymentChangeInput, type RecurringSummary } from '@budget/core';
import { useState, type SubmitEvent } from 'react';
import { type Line, isChanged, type ChangeFormProperties } from './ChangeForm.tsx';
import { useCategories } from '../../../queries/use-queries.ts';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { client } from '../../../api/client.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { SETTLING_AFFECTS } from '../../OverduePayment/settling-affects.ts';
import { updateUpcoming } from '../../../cache/home-lists.ts';
import { updateList } from '../../../cache/lists.ts';
import { parseMoneyInput } from '../../../lib/money-input.ts';

const sizeOf = (text: string) => {
  const parsed = parseMoneyInput(text);
  return parsed === null ? null : Math.abs(parsed);
};

export function useChangeForm({ payment, onDone }: ChangeFormProperties) {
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
  const submit = (event: SubmitEvent) => {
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
  return {
    due,
    isComesIn,
    sign,
    date,
    setDate,
    amountText,
    setAmountText,
    restTo,
    setRestTo,
    lines,
    setLines,
    picker,
    isBlank,
    size,
    sizes,
    rest,
    isSplit,
    isValid,
    onTop,
    change,
    finish,
    submit,
  };
}
