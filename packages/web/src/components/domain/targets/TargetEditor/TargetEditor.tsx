import { TargetButton } from './TargetButton/TargetButton.tsx';
import { TargetPanel } from './TargetPanel/TargetPanel.tsx';
import type { Properties } from './types.ts';
import { useTargetEditor } from './useTargetEditor.ts';

export function TargetEditor(properties: Properties) {
  const { toGo, shown, ...panel } = useTargetEditor(properties);
  return (
    <>
      <TargetButton {...properties} {...panel} toGo={toGo} />
      {shown && <TargetPanel {...properties} {...panel} />}
    </>
  );
}
