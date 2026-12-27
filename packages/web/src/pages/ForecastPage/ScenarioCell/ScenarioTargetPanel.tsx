import type { ScenarioCell as Cell } from '@budget/core';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { ScenarioTarget } from './ScenarioTarget/ScenarioTarget.tsx';
import type { ScenarioCellProperties } from './ScenarioCell.tsx';
import type { useScenarioCell } from './useScenarioCell.ts';

interface ScenarioTargetPanelProperties
  extends
    Pick<ReturnType<typeof useScenarioCell>, 'target' | 'setTarget' | 'rule'>,
    Pick<ScenarioCellProperties, 'base' | 'overlay' | 'month' | 'onChange'> {
  readonly cell: Cell;
}

export function ScenarioTargetPanel({ target, setTarget, rule, cell, onChange, ...shown }: Readonly<ScenarioTargetPanelProperties>) {
  const close = () => {
    setTarget(false);
  };
  return (
    <SlideIn isWide open={target} title={`${rule ? 'Edit' : 'Add'} target for ${cell.line.name}`} onClose={close}>
      <ScenarioTarget
        {...shown}
        cell={cell}
        onClose={close}
        onChange={(next) => {
          close();
          onChange(next);
        }}
      />
    </SlideIn>
  );
}
