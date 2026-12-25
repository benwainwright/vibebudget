import { ConfirmLeaving } from './ConfirmLeaving/ConfirmLeaving.tsx';
import type { Scenario } from '@budget/core';

import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { Loaded } from './Loaded/Loaded.tsx';

import { useScenarioPanel } from './useScenarioPanel.ts';

export const DEFAULT_MONTHS = 12;

export interface ScenarioPanelProperties {
  readonly editing: { scenario: Scenario | null } | null;
  readonly onClose: () => void;
  readonly onSaved: (id: string) => void;
  readonly onDeleted: () => void;
}

export function ScenarioPanel({ editing, onClose, onSaved, onDeleted }: ScenarioPanelProperties) {
  const { changed, setChanged, leaving, setLeaving, close } = useScenarioPanel({ onClose });
  return (
    <>
      <SlideIn
        open={editing !== null}
        title={editing?.scenario ? 'Edit scenario' : 'Create scenario'}
        width="92%"
        bodyStyle={{ padding: 0 }}
        onClose={() => {
          changed ? setLeaving(true) : close();
        }}
      >
        <Loaded
          scenario={editing?.scenario ?? null}
          onChanged={() => {
            setChanged(true);
          }}
          onClose={() => {
            changed ? setLeaving(true) : close();
          }}
          onSaved={(id) => {
            close();
            onSaved(id);
          }}
          onDeleted={() => {
            close();
            onDeleted();
          }}
        />
      </SlideIn>
      <ConfirmLeaving leaving={leaving} close={close} setLeaving={setLeaving} />
    </>
  );
}
