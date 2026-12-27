import { FormButtons } from '#src/components/FormButtons/FormButtons.tsx';
import { RecurringAmount } from './RecurringAmount.tsx';
import { NameAndDates } from './NameAndDates.tsx';
import { type RecurringSummary } from '@budget/core';
import { type RecurringInput } from './recurring-input.ts';

import { Flex } from 'antd';

import { QueryEditor } from '#src/components/QueryEditor/QueryEditor.tsx';
import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import { useRecurringForm } from './useRecurringForm.ts';

export interface RecurringFormProperties {
  readonly series: RecurringSummary | null;
  readonly initial?: RecurringInput | undefined;
  readonly onDone: () => void;
}

export function RecurringForm({ series, initial, onDone }: RecurringFormProperties) {
  const { submit, categories, ...form } = useRecurringForm({ series, initial, onDone });
  return (
    <form onSubmit={submit} aria-label="Scheduled payment">
      <Flex vertical gap={16}>
        <NameAndDates {...form} />
        <RecurringAmount {...form} />
        <QueryEditor value={form.query} onChange={form.setQuery} error={form.show(form.problems.query)} />
        <CategorySelect
          label="Category (optional)"
          hideLabel={false}
          value={form.categoryId}
          groups={categories.data?.groups ?? []}
          categories={categories.data?.categories ?? []}
          onChange={form.setCategoryId}
        />
        <FormButtons save={series ? 'Save' : 'Add'} onCancel={onDone} />
      </Flex>
    </form>
  );
}
