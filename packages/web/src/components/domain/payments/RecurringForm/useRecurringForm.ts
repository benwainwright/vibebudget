import { requirePresent } from '@budget/core';
import type { SubmitEvent } from 'react';
import { useProblems } from '#src/lib/useProblems.ts';
import { useCategories } from '#src/queries/use-queries.ts';
import { readSchedule } from './read-schedule.ts';
import { buildBlankSchedule } from './recurring-input.ts';
import type { RecurringFormProperties } from './RecurringForm.tsx';
import { useRecurringFields } from './useRecurringFields.ts';
import { useSaveRecurring } from './useSaveRecurring.ts';

export function useRecurringForm({ series, initial, onDone, onAdded }: RecurringFormProperties) {
  const categories = useCategories();
  const fields = useRecurringFields(series ?? initial ?? buildBlankSchedule());
  const { schedule, problems: found } = readSchedule(fields);
  const { problems, show, isRight } = useProblems(found);
  const save = useSaveRecurring(series);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    if (!isRight()) {
      return;
    }
    const added = requirePresent(schedule);
    save.mutate(added);
    onAdded?.(added.name);
    onDone();
  };
  return { ...fields, categories, problems, show, submit };
}
