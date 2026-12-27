import type { Scenario } from '@budget/core';

import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { Loaded } from './Loaded.tsx';

export interface ScenarioPanelProperties {
  readonly editing: { scenario: Scenario | null } | null;
  readonly onClose: () => void;
  readonly onSaved: (id: string) => void;
  readonly onDeleted: () => void;
}

export function ScenarioPanel({ editing, onClose, onSaved, onDeleted }: ScenarioPanelProperties) {
  const scenario = editing?.scenario ?? null;
  return (
    <SlideIn
      open={editing !== null}
      title={scenario ? `Edit ${scenario.name}` : 'Add scenario'}
      width="92%"
      bodyStyle={{ padding: 0 }}
      onClose={onClose}
    >
      <Loaded
        scenario={scenario}
        onClose={onClose}
        onSaved={(id) => {
          onClose();
          onSaved(id);
        }}
        onDeleted={() => {
          onClose();
          onDeleted();
        }}
      />
    </SlideIn>
  );
}
