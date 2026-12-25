import { RecurringForm } from '../../components/RecurringForm/RecurringForm.tsx';
import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import type { Schedules } from './useRecurringPage.ts';

type ScheduleEditorProperties = Readonly<Pick<Schedules, 'editing' | 'closeEditor'>>;

export function ScheduleEditor({ editing, closeEditor }: ScheduleEditorProperties) {
  return (
    <SlideIn
      open={editing !== null}
      onClose={closeEditor}
      title={editing === 'new' ? 'Add scheduled transaction' : 'Edit scheduled transaction'}
      width={560}
    >
      {editing !== null && <RecurringForm series={editing === 'new' ? null : editing} onDone={closeEditor} />}
    </SlideIn>
  );
}
