import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { formatMonth } from '@budget/core';
import { ScenarioCell } from '#src/pages/ForecastPage/ScenarioCell/ScenarioCell.tsx';
import type { useScenarioEditor } from './useScenarioEditor.ts';
import type { ScenarioEditorProperties } from './ScenarioEditor.tsx';

type CellPanelProperties = Readonly<
  Pick<ReturnType<typeof useScenarioEditor>, 'cell' | 'categoryName' | 'setCell' | 'overlay' | 'applied' | 'change'> &
    Pick<ScenarioEditorProperties, 'base'>
>;

export function CellPanel({ cell, categoryName, setCell, overlay, applied, change, base }: CellPanelProperties) {
  return (
    <SlideIn
      open={cell !== null}
      title={cell && `${categoryName(cell.categoryId)}, ${formatMonth(cell.month)}`}
      width={460}
      onClose={() => {
        setCell(null);
      }}
    >
      {cell && <ScenarioCell base={base} overlay={overlay} applied={applied} onChange={change} {...cell} />}
    </SlideIn>
  );
}
