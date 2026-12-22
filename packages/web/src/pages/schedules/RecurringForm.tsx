import {
  addPeriod,
  FREQUENCIES,
  isCustom,
  MAX_REPEAT,
  REPEAT_UNITS,
  repeatOf,
  recurringSchema,
  toDecimalString,
  type Frequency,
  type IsoDate,
  type Minor,
  type RecurringInput as SavedSchedule,
  type RecurringSummary,
  type RepeatUnit,
} from '@budget/core';
import { Button, Flex, Segmented } from 'antd';
import { useState, type FormEvent } from 'react';
import { client, unwrap } from '../../api.ts';
import { tempId, updateList } from '../../cache.ts';
import { CategorySelect } from '../../components/CategorySelect.tsx';
import { QueryEditor } from '../../components/QueryEditor.tsx';
import { FREQUENCY_LABELS } from '../../labels.ts';
import { firstProblem } from '../../forms.ts';
import { parseMoneyInput } from '../../format.ts';
import { notifyError } from '../../notify.ts';
import { useCategories, useOptimistic } from '../../queries.ts';
import { NumberField, SelectField, SwitchField, TextField } from '../../ui.tsx';

export interface RecurringInput {
  name: string;
  frequency: Frequency;
  categoryId: string | null;
  query: string;
  amount: Minor | null;
  /** Null in a new one until you choose it, and in ones saved before schedules had to have one. */
  anchorDate: IsoDate | null;
  /** When the payment after the first is due, if not one period on. */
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

/** Adds or edits a scheduled transaction. `initial` fills in a new one, e.g. from a transaction. */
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
  // Until you change it, the next payment is one period after the first.
  const [nextText, setNextText] = useState<string | null>(start.nextDate);
  const custom = isCustom(frequency);
  const repeat = repeatOf(frequency === 'once' ? 'monthly' : frequency);
  const followsOn = frequency !== 'once' && anchorDate ? addPeriod(anchorDate, frequency) : '';
  const nextShown = frequency === 'once' ? '' : (nextText ?? followsOn);
  const [direction, setDirection] = useState<'outflow' | 'inflow'>(start.amount !== null && start.amount > 0 ? 'inflow' : 'outflow');
  const [amountText, setAmountText] = useState(start.amount === null ? '' : toDecimalString(Math.abs(start.amount)));
  const [isSalary, setIsSalary] = useState(start.isSalary);
  // One saved without a date, before it had to have one, says so straight away.
  const [tried, setTried] = useState(series !== null);
  const save = useOptimistic({
    mutationFn: (input: SavedSchedule) =>
      series
        ? unwrap(client.recurring[':id'].$patch({ param: { id: series.id }, json: input }))
        : unwrap(client.recurring.$post({ json: input })),
    // Saving relinks transactions, which can change their categories.
    affects: [['recurring'], ['transactions'], ['budget']],
    update: (queryClient, input) =>
      updateList<RecurringSummary>(queryClient, ['recurring'], (list) =>
        series
          ? list.map((existing) => (existing.id === series.id ? { ...existing, ...input } : existing))
          : [
              ...list,
              {
                id: tempId(),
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
      ),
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
          <SelectField
            label="How often"
            options={[...FREQUENCIES.map((value) => ({ value, label: FREQUENCY_LABELS[value] })), { value: 'custom', label: 'Custom' }]}
            value={custom ? 'custom' : frequency}
            // A custom one starts from how often it was.
            onChange={(value) => setFrequency(value === 'custom' ? `every ${repeat.count} ${repeat.unit}` : (value as Frequency))}
            style={{ flex: 1, minWidth: 160 }}
          />
          {custom && (
            <Flex gap={12} style={{ flex: 1, minWidth: 220 }}>
              <NumberField
                label="Every"
                min={1}
                max={MAX_REPEAT}
                precision={0}
                value={repeat.count}
                onChange={(count) => setFrequency(`every ${count} ${repeat.unit}`)}
                style={{ flex: 1 }}
              />
              <SelectField<RepeatUnit>
                label="Unit"
                options={REPEAT_UNITS.map((value) => ({ value, label: `${value[0]!.toUpperCase()}${value.slice(1)}` }))}
                value={repeat.unit}
                onChange={(unit) => setFrequency(`every ${repeat.count} ${unit as RepeatUnit}`)}
                style={{ flex: 1 }}
              />
            </Flex>
          )}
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
            onChange={(value) => setDirection(value as 'outflow' | 'inflow')}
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
