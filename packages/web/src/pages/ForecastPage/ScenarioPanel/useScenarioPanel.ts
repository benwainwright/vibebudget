import { useState } from 'react';
import type { ScenarioPanelProperties } from './ScenarioPanel.tsx';

export function useScenarioPanel({
  onClose,
  onSaved,
  onDeleted,
}: Omit<ScenarioPanelProperties, 'editing'>) {
  const [isChanged, setIsChanged] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    setIsChanged(false);
    onClose();
  };
  const outcomes = {
    onChanged: () => {
      setIsChanged(true);
    },
    onClose: () => {
      if (isChanged) {
        setLeaving(true);
      } else {
        close();
      }
    },
    onSaved: (id: string) => {
      close();
      onSaved(id);
    },
    onDeleted: () => {
      close();
      onDeleted();
    },
  };
  return { outcomes, leaving, setLeaving, close };
}
