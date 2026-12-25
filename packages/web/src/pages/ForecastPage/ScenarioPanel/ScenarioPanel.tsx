import { ConfirmLeaving } from './ConfirmLeaving.tsx';
import type { Scenario } from '@budget/core';

import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { Loaded } from './Loaded.tsx';

import { useScenarioPanel } from './useScenarioPanel.ts';

export const DEFAULT_MONTHS = 12;

export interface ScenarioPanelProperties {
  readonly editing: { scenario: Scenario | null } | null;
  readonly onClose: () => void;
  readonly onSaved: (id: string) => void;
  readonly onDeleted: () => void;
}

export function ScenarioPanel({ editing, onClose, onSaved, onDeleted }: ScenarioPanelProperties) {
  const { outcomes, leaving, setLeaving, close } = useScenarioPanel({ onClose, onSaved, onDeleted });
  const scenario = editing?.scenario ?? null;
  return (
    <>
      <SlideIn
        open={editing !== null}
        title={scenario ? 'Edit scenario' : 'Create scenario'}
        width="92%"
        bodyStyle={{ padding: 0 }}
        onClose={outcomes.onClose}
      >
        <Loaded scenario={scenario} {...outcomes} />
      </SlideIn>
      <ConfirmLeaving leaving={leaving} close={close} setLeaving={setLeaving} />
    </>
  );
}
