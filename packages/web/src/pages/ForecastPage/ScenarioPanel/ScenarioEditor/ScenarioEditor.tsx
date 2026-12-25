import { CellPanel } from './CellPanel/CellPanel.tsx';
import { ConfirmDeleting } from './ConfirmDeleting/ConfirmDeleting.tsx';
import { EditorButtons } from './EditorButtons/EditorButtons.tsx';
import { ScenarioName } from './ScenarioName/ScenarioName.tsx';
import type { EditorProperties } from './types.ts';
import type { Base } from '../../scenario/scenario.ts';

import { ScenarioIncome } from '../../ScenarioIncome/ScenarioIncome.tsx';
import { MonthPicker } from '../MonthPicker/MonthPicker.tsx';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import { ScenarioGrid } from '../../ScenarioGrid/ScenarioGrid.tsx';

import { useScenarioEditor } from './useScenarioEditor.ts';

export interface ScenarioEditorProperties extends EditorProperties {
  readonly base: Base;
}

export function ScenarioEditor({ scenario, base, onChanged, onClose, onSaved, onDeleted }: ScenarioEditorProperties) {
  const {
    isNarrow,
    thisMonth,
    name,
    setName,
    overlay,
    count,
    setCount,
    shown,
    setShown,
    cell,
    setCell,
    tried,
    deleting,
    setDeleting,
    change,
    months,
    applied,
    categoryName,
    save,
    remove,
    submit,
  } = useScenarioEditor({ scenario, base, onChanged, onSaved, onDeleted });

  return (
    <div className="scenario-editor">
      <div className="scenario-body">
        <ScenarioName
          name={name}
          setName={setName}
          tried={tried}
          isNarrow={isNarrow}
          count={count}
          setCount={setCount}
          onChanged={onChanged}
        />
        <ScenarioIncome base={base} overlay={overlay} applied={applied} onChange={change} />
        {isNarrow && <MonthPicker first={thisMonth} value={shown} onChange={setShown} />}
        <Muted small>
          What each category needs from each month. {isNarrow ? 'Tap' : 'Press'} an amount to change its target or payments. Anything that
          differs from your real budget is highlighted, and nothing here changes it.
        </Muted>
        <ScenarioGrid
          base={base}
          overlay={overlay}
          months={months}
          onOpen={(categoryId, month) => {
            setCell({ categoryId, month });
          }}
        />
      </div>
      <EditorButtons setDeleting={setDeleting} save={save} submit={submit} scenario={scenario} onClose={onClose} />
      <CellPanel
        cell={cell}
        categoryName={categoryName}
        setCell={setCell}
        overlay={overlay}
        applied={applied}
        change={change}
        base={base}
      />
      {scenario && <ConfirmDeleting deleting={deleting} remove={remove} setDeleting={setDeleting} scenario={scenario} />}
    </div>
  );
}
