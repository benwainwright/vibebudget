import { hasText, type RecurringSummary } from '@budget/core';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

export function useEditedSchedule(schedules: readonly RecurringSummary[]) {
  const [parameters, setParameters] = useSearchParams();
  const [chosen, setEditing] = useState<RecurringSummary | 'new' | null>(null);
  const editId = parameters.get('edit');
  const editing = chosen ?? schedules.find((series) => series.id === editId) ?? null;
  const closeEditor = () => {
    setEditing(null);
    if (hasText(editId)) {
      setParameters({}, { replace: true });
    }
  };
  return { editing, setEditing, closeEditor };
}
