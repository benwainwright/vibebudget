import styles from './ScenarioEditor.module.css';
import { CellPanel } from './CellPanel.tsx';
import { ConfirmDeleting } from './ConfirmDeleting.tsx';
import { EditorButtons } from './EditorButtons/EditorButtons.tsx';
import { ScenarioName } from './ScenarioName.tsx';
import type { EditorProperties } from './types.ts';
import type { Base } from '../../scenario/scenario.ts';

import { ScenarioIncome } from '../../ScenarioIncome/ScenarioIncome.tsx';
import { MonthPicker } from '../MonthPicker.tsx';
import { Muted } from '../../../../components/Muted.tsx';
import { ScenarioGrid } from '../../ScenarioGrid/ScenarioGrid.tsx';

import { useScenarioEditor } from './useScenarioEditor.ts';

export interface ScenarioEditorProperties extends EditorProperties {
  readonly base: Base;
}

export function ScenarioEditor(properties: ScenarioEditorProperties) {
  const { scenario, base, onChanged, onClose } = properties;
  const editor = useScenarioEditor(properties);
  const { isNarrow, overlay, setCell } = editor;
  return (
    <div className={styles['scenarioEditor']}>
      <div className={styles['scenarioBody']}>
        <ScenarioName {...editor} onChanged={onChanged} />
        <ScenarioIncome base={base} overlay={overlay} applied={editor.applied} onChange={editor.change} />
        {isNarrow && <MonthPicker first={editor.thisMonth} value={editor.shown} onChange={editor.setShown} />}
        <Muted small>
          What each category needs from each month. {isNarrow ? 'Tap' : 'Press'} an amount to change its target or payments. Anything that
          differs from your real budget is highlighted, and nothing here changes it.
        </Muted>
        <ScenarioGrid
          base={base}
          overlay={overlay}
          months={editor.months}
          onOpen={(categoryId, month) => {
            setCell({ categoryId, month });
          }}
        />
      </div>
      <EditorButtons {...editor} scenario={scenario} onClose={onClose} />
      <CellPanel {...editor} base={base} />
      {scenario && <ConfirmDeleting {...editor} scenario={scenario} />}
    </div>
  );
}
