import { useState, type SubmitEvent } from 'react';
import { notifyError } from '../../notify/notify.ts';
import { useCategories } from '../../queries/use-queries.ts';
import { readSchedule } from './read-schedule.ts';
import { blankSchedule } from './recurring-input.ts';
import type { RecurringFormProperties } from './RecurringForm.tsx';
import { useRecurringFields } from './useRecurringFields.ts';
import { useSaveRecurring } from './useSaveRecurring.ts';

export function useRecurringForm({ series, initial, onDone }: RecurringFormProperties) {
  const categories = useCategories();
  const fields = useRecurringFields(series ?? initial ?? blankSchedule());
  const [tried, setTried] = useState(series !== null);
  const save = useSaveRecurring(series);
  const submit = (event: SubmitEvent) => {
    event.preventDefault();
    const { schedule, problem } = readSchedule(fields);
    setTried(true);
    if (!schedule) {
      notifyError(new Error(problem));
      return;
    }
    save.mutate(schedule);
    onDone();
  };
  return { ...fields, categories, tried, submit };
}
