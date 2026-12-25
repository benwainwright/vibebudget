import { RecurringAmount } from './RecurringAmount/RecurringAmount.tsx';
import { NameAndDates } from './NameAndDates/NameAndDates.tsx';
import { type RecurringSummary } from '@budget/core';
import { type RecurringInput } from './recurring-input.ts';

import { Flex, Button } from 'antd';

import { QueryEditor } from '../QueryEditor/QueryEditor.tsx';
import { CategorySelect } from '../CategorySelect/CategorySelect.tsx';
import { useRecurringForm } from './useRecurringForm.ts';

export interface RecurringFormProperties {
  readonly series: RecurringSummary | null;
  readonly initial?: RecurringInput | undefined;
  readonly onDone: () => void;
}

export function RecurringForm({ series, initial, onDone }: RecurringFormProperties) {
  const {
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
  } = useRecurringForm({ series, initial, onDone });

  return (
    <form onSubmit={submit} aria-label="Scheduled transaction">
      <Flex vertical gap={16}>
        <NameAndDates
          name={name}
          setName={setName}
          frequency={frequency}
          setFrequency={setFrequency}
          tried={tried}
          anchorDate={anchorDate}
          setAnchorDate={setAnchorDate}
          nextShown={nextShown}
          setNextText={setNextText}
        />
        <RecurringAmount
          direction={direction}
          setDirection={setDirection}
          amountText={amountText}
          setAmountText={setAmountText}
          isSalary={isSalary}
          setIsSalary={setIsSalary}
        />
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
