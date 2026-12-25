import { useState } from 'react';
import { type ScenarioPanelProperties } from './ScenarioPanel.tsx';

export function useScenarioPanel({ onClose }: Pick<ScenarioPanelProperties, 'onClose'>) {
  const [changed, setChanged] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    setChanged(false);
    onClose();
  };
  return { changed, setChanged, leaving, setLeaving, close };
}
