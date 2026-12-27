import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { RecurringAmount } from './RecurringAmount.tsx';
import { NameAndDates } from './NameAndDates.tsx';
import { definedOnly, type RecurringSummary } from '@budget/core';
import { type RecurringInput } from './recurring-input.ts';

import { Flex } from 'antd';

import { QueryEditor } from '#src/components/domain/rules/QueryEditor/QueryEditor.tsx';
import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { scheduleWarning } from '#src/pages/RecurringPage/schedule-warning.ts';
import { useRecurringForm } from './useRecurringForm.ts';

export interface RecurringFormProperties {
  readonly series: RecurringSummary | null;
  readonly initial?: RecurringInput | undefined;
  readonly onDone: () => void;
  readonly onAdded?: (name: string) => void;
  readonly onDelete?: () => void;
}

export function RecurringForm({
  series,
  initial,
  onDone,
  onAdded,
  onDelete,
}: RecurringFormProperties) {
  const { submit, ...form } = useRecurringForm({
    series,
    initial,
    onDone,
    ...definedOnly({ onAdded }),
  });
  return (
    <form onSubmit={submit} aria-label="Scheduled payment">
      <Flex vertical gap={16}>
        <NameAndDates {...form} />
        <RecurringAmount {...form} />
        <QueryEditor
          value={form.query}
          onChange={form.setQuery}
          error={form.show(form.problems.query)}
        />
        <CategorySelect
          label="Category"
          optional
          value={form.categoryId}
          onChange={form.setCategoryId}
        />
        <FormButtons
          save={series ? 'Save' : 'Add'}
          onCancel={onDone}
          extra={
            series &&
            onDelete && (
              <DeleteButton
                hasLabel
                label={`Delete ${series.name}`}
                warning={scheduleWarning(series)}
                onConfirm={onDelete}
              />
            )
          }
        />
      </Flex>
    </form>
  );
}
