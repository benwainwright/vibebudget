import type { ScenarioCell as Cell } from '@budget/core';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { ScenarioTarget } from './ScenarioTarget/ScenarioTarget.tsx';
import type { ScenarioCellProperties } from './ScenarioCell.tsx';
import type { useScenarioCell } from './useScenarioCell.ts';

interface ScenarioTargetPanelProperties
  extends
    Pick<ReturnType<typeof useScenarioCell>, 'target' | 'setTarget'>,
    Pick<ScenarioCellProperties, 'base' | 'overlay' | 'month' | 'onChange'> {
  readonly cell: Cell;
}

export function ScenarioTargetPanel({
  target,
  setTarget,
  base,
  overlay,
  month,
  onChange,
  cell,
}: Readonly<ScenarioTargetPanelProperties>) {
  return (
    <SlideIn
      open={target}
      title={`Target for ${cell.line.name}`}
      onClose={() => {
        setTarget(false);
      }}
    >
      <ScenarioTarget
        base={base}
        overlay={overlay}
        cell={cell}
        month={month}
        onClose={() => {
          setTarget(false);
        }}
        onChange={(next) => {
          setTarget(false);
          onChange(next);
        }}
      />
    </SlideIn>
  );
}
