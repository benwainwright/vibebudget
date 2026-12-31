import { CutShort } from '#src/components/core/CutShort.tsx';
import styles from './ScenarioGrid.module.css';
import { requirePresent, type Minor } from '@budget/core';
import { GridCell } from './GridCell.tsx';
import type { ScenarioGridProperties } from './ScenarioGrid.tsx';
import type { PlannedMonth } from './useScenarioGrid.ts';

interface Needed {
  readonly need: Minor;
  readonly asked: boolean;
}

interface GridRowProperties extends Pick<ScenarioGridProperties, 'onOpen'> {
  readonly id: string | null;
  readonly name: string;
  readonly real: readonly PlannedMonth[];
  readonly planned: readonly PlannedMonth[];
}

const buildNeededIn = ({ cells, other }: PlannedMonth, id: string | null): Needed => {
  if (id === null) {
    return { need: other, asked: false };
  }
  const { need, target } = requirePresent(cells.get(id));
  return { need, asked: target !== null };
};

export function GridRow({ id, name, real, planned, onOpen }: GridRowProperties) {
  const usual = real.map((month) => buildNeededIn(month, id).need);
  return (
    <tr>
      <th scope="row" className="sticky-left">
        <CutShort className={styles['scenarioName']} text={name} />
      </th>
      {planned.map((plan, index) => (
        <GridCell
          key={plan.month}
          name={name}
          month={plan.month}
          was={requirePresent(usual.at(index))}
          {...buildNeededIn(plan, id)}
          onOpen={() => {
            onOpen(id, plan.month);
          }}
        />
      ))}
    </tr>
  );
}
