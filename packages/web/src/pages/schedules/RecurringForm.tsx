import {
  addPeriod,
  recurringSchema,
  toDecimalString,
  type Frequency,
  type IsoDate,
  type Minor,
  type RecurringInput as SavedSchedule,
  type RecurringSummary,
} from '@budget/core';
import { Button, Flex, Segmented } from 'antd';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../../api.ts';
import { temporaryId, updateList } from '../../cache.ts';
import { CategorySelect } from '../../components/CategorySelect.tsx';
import { FrequencyField } from '../../components/FrequencyField.tsx';
import { QueryEditor } from '../../components/QueryEditor.tsx';
import { firstProblem } from '../../forms.ts';
import { parseMoneyInput } from '../../format.ts';
import { notifyError } from '../../notify.ts';
import { useCategories, useOptimistic } from '../../queries.ts';
import { SwitchField, TextField } from '../../ui.tsx';

export interface RecurringInput {
  name: string;
  frequency: Frequency;
  categoryId: string | null;
  query: string;
  amount: Minor | null;
  anchorDate: IsoDate | null;
  nextDate: IsoDate | null;
  isSalary: boolean;
}

export const blankSchedule = (): RecurringInput => ({
  name: '',
  frequency: 'monthly',
  categoryId: null,
  query: '',
  amount: null,
  anchorDate: null,
  nextDate: null,
  isSalary: false,
});

export function RecurringForm({
  series,
  initial,
  onDone,
}: {
  series: RecurringSummary | null;
  initial?: RecurringInput;
  onDone: () => void;
}) {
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

  const submit = (event: FormEvent) => {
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

  return (
    <form onSubmit={submit} aria-label="Scheduled transaction">
      <Flex vertical gap={16}>
        <Flex gap={12} align="flex-start" wrap>
          <TextField label="Name" placeholder="e.g. Rent" value={name} onChange={setName} style={{ flex: 1, minWidth: 160 }} />
          <FrequencyField value={frequency} onChange={setFrequency} once />
          <TextField
            label={frequency === 'once' ? 'Date' : 'Date of one payment'}
            description={frequency === 'once' ? undefined : 'Such as the last one'}
            error={tried && !anchorDate ? 'Needed for the budget and forecast to include it' : undefined}
            type="date"
            value={anchorDate}
            onChange={setAnchorDate}
            style={{ flex: 1, minWidth: 160 }}
          />
          {frequency !== 'once' && (
            <TextField
              label="Next payment"
              description="The rest follow on from it. Change it if that payment was late"
              type="date"
              value={nextShown}
              onChange={setNextText}
              style={{ flex: 1, minWidth: 160 }}
            />
          )}
        </Flex>
        <Flex gap={12} align="flex-end" wrap>
          <Segmented
            aria-label="Direction"
            value={direction}
            onChange={(value) => {
              setDirection(value as 'outflow' | 'inflow');
            }}
            options={[
              { value: 'outflow', label: 'Payment' },
              { value: 'inflow', label: 'Income' },
            ]}
          />
          <TextField label="Amount" placeholder="Not set" value={amountText} onChange={setAmountText} width={130} />
          {direction === 'inflow' && (
            <SwitchField
              label="This is my salary"
              description="Pay days divide your budget into periods for auto budget"
              checked={isSalary}
              onChange={setIsSalary}
            />
          )}
        </Flex>
        <QueryEditor value={query} onChange={setQuery} />
        <CategorySelect
          label="Category (optional)"
          hideLabel={false}
          value={categoryId}
          groups={categories.data?.groups ?? []}
          categories={categories.data?.categories ?? []}
          onChange={setCategoryId}
        />
        <Button type="primary" htmlType="submit">
          Save scheduled transaction
        </Button>
      </Flex>
    </form>
  );
}
