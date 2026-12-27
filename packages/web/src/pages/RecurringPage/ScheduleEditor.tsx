import { RecurringForm } from '#src/components/RecurringForm/RecurringForm.tsx';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import type { Schedules } from './useRecurringPage.ts';

type ScheduleEditorProperties = Readonly<Pick<Schedules, 'editing' | 'closeEditor'>>;

export function ScheduleEditor({ editing, closeEditor }: ScheduleEditorProperties) {
  return (
    <SlideIn
      open={editing !== null}
      onClose={closeEditor}
      title={editing === 'new' ? 'Add scheduled payment' : editing && `Edit ${editing.name}`}
      width={560}
    >
      {editing !== null && <RecurringForm series={editing === 'new' ? null : editing} onDone={closeEditor} />}
    </SlideIn>
  );
}
