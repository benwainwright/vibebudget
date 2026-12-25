import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { RecurringForm } from '#src/components/RecurringForm/RecurringForm.tsx';
import { scheduleFromSuggestion } from './schedule-from-suggestion.ts';
import type { useScheduleSuggestions } from './useScheduleSuggestions.ts';

type SuggestionPanelProperties = Readonly<Pick<ReturnType<typeof useScheduleSuggestions>, 'creating' | 'setCreating'>>;

export function SuggestionPanel({ creating, setCreating }: SuggestionPanelProperties) {
  return (
    <SlideIn
      open={creating !== null}
      onClose={() => {
        setCreating(null);
      }}
      title="Add scheduled transaction"
      width={560}
    >
      {creating && (
        <RecurringForm
          series={null}
          initial={scheduleFromSuggestion(creating)}
          onDone={() => {
            setCreating(null);
          }}
        />
      )}
    </SlideIn>
  );
}
