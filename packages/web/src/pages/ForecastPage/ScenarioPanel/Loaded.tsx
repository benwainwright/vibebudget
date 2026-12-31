import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import type { EditorProperties } from './ScenarioEditor/types.ts';
import { useScenarioBase } from '#src/queries/use-queries.ts';

import { ScenarioEditor } from './ScenarioEditor/ScenarioEditor.tsx';

export function Loaded(properties: EditorProperties) {
  const base = useScenarioBase();
  if (base.isLoadingError) {
    return <LoadFailed what="your budget" />;
  }
  if (!base.data) {
    return <Loading />;
  }
  return <ScenarioEditor {...properties} base={base.data} />;
}
