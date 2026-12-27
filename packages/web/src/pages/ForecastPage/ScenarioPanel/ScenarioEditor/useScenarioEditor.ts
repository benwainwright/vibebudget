import { useState } from 'react';
import type { ScenarioEditorProperties } from './types.ts';
import { useOverlay } from './useOverlay.ts';
import { useRemoveScenario } from './useRemoveScenario.ts';
import { useSaveScenario } from './useSaveScenario.ts';
import { useShownMonths } from './useShownMonths.ts';

export function useScenarioEditor(properties: ScenarioEditorProperties) {
  const { scenario, base, onChanged, onSaved, onDeleted } = properties;
  const [name, setName] = useState(scenario?.name ?? '');
  const [isTried, setIsTried] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const planning = useOverlay({ scenario, base, onChanged });
  const save = useSaveScenario({ scenario, onSaved });
  const remove = useRemoveScenario(onDeleted);
  const trimmed = name.trim();
  const submit = () => {
    setIsTried(true);
    if (trimmed !== '') {
      save.mutate({ name: trimmed, overlay: planning.overlay });
    }
  };
  const naming = { name, setName, isMissingName: isTried && trimmed === '' };
  return {
    ...naming,
    ...planning,
    ...useShownMonths(base.today),
    deleting,
    setDeleting,
    save,
    remove,
    submit,
  };
}
