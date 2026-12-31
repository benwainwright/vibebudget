import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { RecurringForm } from '#src/components/domain/payments/RecurringForm/RecurringForm.tsx';
import { buildScheduleFromSuggestion } from './schedule-from-suggestion.ts';
import type { useScheduleSuggestions } from './useScheduleSuggestions.ts';

type SuggestionPanelProperties = Readonly<Pick<ReturnType<typeof useScheduleSuggestions>, 'creating' | 'setCreating'>>;

export function SuggestionPanel({ creating, setCreating }: SuggestionPanelProperties) {
  return (
    <SlideIn
      open={creating !== null}
      onClose={() => {
        setCreating(null);
      }}
      title="Add scheduled payment"
      isWide
    >
      {creating && (
        <RecurringForm
          series={null}
          initial={buildScheduleFromSuggestion(creating)}
          onDone={() => {
            setCreating(null);
          }}
        />
      )}
    </SlideIn>
  );
}
