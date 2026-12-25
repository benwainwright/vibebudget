import { useCategories } from '../../queries/use-queries.ts';
import { blankSchedule } from './recurring-input.ts';
import { useState, type SubmitEvent } from 'react';
import {
  type Frequency,
  addPeriod,
  toDecimalString,
  type RecurringInput as SavedSchedule,
  type RecurringSummary,
  recurringSchema,
} from '@budget/core';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateList } from '../../cache/lists.ts';
import { temporaryId } from '../../cache/temporary-id.ts';
import { parseMoneyInput } from '../../lib/money-input.ts';
import { notifyError } from '../../notify/notify.ts';
import { firstProblem } from '../../lib/first-problem.ts';
import { type RecurringFormProperties } from './RecurringForm.tsx';

export function useRecurringForm({ series, initial, onDone }: RecurringFormProperties) {
  const categories = useCategories();
  const start = series ?? initial ?? blankSchedule();
  const [name, setName] = useState(start.name);
  const [frequency, setFrequency] = useState<Frequency>(start.frequency);
  const [categoryId, setCategoryId] = useState<string | null>(start.categoryId);
  const [query, setQuery] = useState(start.query);
  const [anchorDate, setAnchorDate] = useState(start.anchorDate ?? '');
  const [nextText, setNextText] = useState<string | null>(start.nextDate);
  const followsOn = frequency !== 'once' && anchorDate ? addPeriod(anchorDate, frequency) : '';
  const nextShown = frequency === 'once' ? '' : (nextText ?? followsOn);
  const [direction, setDirection] = useState<'outflow' | 'inflow'>(start.amount !== null && start.amount > 0 ? 'inflow' : 'outflow');
  const [amountText, setAmountText] = useState(start.amount === null ? '' : toDecimalString(Math.abs(start.amount)));
  const [isSalary, setIsSalary] = useState(start.isSalary);
  const [tried, setTried] = useState(series !== null);
  const save = useOptimistic({
    mutationFn: (input: SavedSchedule) =>
      series
        ? unwrap(client.recurring[':id'].$patch({ param: { id: series.id }, json: input }))
        : unwrap(client.recurring.$post({ json: input })),
    affects: [['recurring'], ['transactions'], ['budget']],
    update: (queryClient, input) => {
      updateList<RecurringSummary>({
        queryClient,
        queryKey: ['recurring'],
        change: (list) =>
          series
            ? list.map((existing) => (existing.id === series.id ? { ...existing, ...input } : existing))
            : [
                ...list,
                {
                  id: temporaryId(),
                  sortOrder: Number.MAX_SAFE_INTEGER,
                  matched: 0,
                  lastDate: null,
                  lastAmount: null,
                  nextDue: input.nextDate ?? input.anchorDate,
                  next: null,
                  settledByHand: null,
                  ...input,
                },
              ],
      });
    },
  });
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const parsed = amountText.trim() === '' ? null : parseMoneyInput(amountText);
    if (parsed === null && amountText.trim() !== '') {
      notifyError(new Error('Enter the amount as a number, like 12.50'));
      return;
    }
    const size = parsed === null ? null : Math.abs(parsed);
    const amount = size === null ? null : direction === 'outflow' ? -size : size;
    const input = {
      name,
      frequency,
      categoryId,
      query: query.trim(),
      amount,
      anchorDate: anchorDate || null,
      nextDate: nextShown && nextShown !== followsOn ? nextShown : null,
      isSalary: direction === 'inflow' && isSalary,
    };
    setTried(true);
    const checked = recurringSchema.safeParse(input);
    if (!checked.success) {
      notifyError(new Error(firstProblem(checked) as string));
      return;
    }
    save.mutate(checked.data);
    onDone();
  };
  return {
    categories,
    name,
    setName,
    frequency,
    setFrequency,
    categoryId,
    setCategoryId,
    query,
    setQuery,
    anchorDate,
    setAnchorDate,
    setNextText,
    nextShown,
    direction,
    setDirection,
    amountText,
    setAmountText,
    isSalary,
    setIsSalary,
    tried,
    submit,
  };
}
