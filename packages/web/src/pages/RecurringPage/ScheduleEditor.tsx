import { RecurringForm } from '#src/components/domain/payments/RecurringForm/RecurringForm.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import type { Schedules } from './useRecurringPage.ts';

type ScheduleEditorProperties = Readonly<Pick<Schedules, 'editing' | 'closeEditor' | 'remove'>>;

export function ScheduleEditor({ editing, closeEditor, remove }: ScheduleEditorProperties) {
  return (
    <SlideIn
      open={editing !== null}
      onClose={closeEditor}
      title={editing === 'new' ? 'Add scheduled payment' : editing && `Edit ${editing.name}`}
      isWide
    >
      {editing === 'new' && <RecurringForm series={null} onDone={closeEditor} />}
      {editing !== null && editing !== 'new' && (
        <RecurringForm
          series={editing}
          onDone={closeEditor}
          onDelete={() => {
            closeEditor();
            remove(editing);
          }}
        />
      )}
    </SlideIn>
  );
}
