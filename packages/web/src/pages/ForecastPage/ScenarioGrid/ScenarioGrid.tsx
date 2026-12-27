import { clsx } from 'clsx';
import styles from './ScenarioGrid.module.css';
import type { Month, ScenarioOverlay } from '@budget/core';
import type { Base } from '#src/pages/ForecastPage/scenario/scenario.ts';
import { GridGroupRows } from './GridGroupRows.tsx';
import { GridHead } from './GridHead.tsx';
import { GridRow } from './GridRow.tsx';
import { GridTotals } from './GridTotals.tsx';
import { useScenarioGrid } from './useScenarioGrid.ts';

export interface ScenarioGridProperties {
  readonly base: Base;
  readonly overlay: ScenarioOverlay;
  readonly months: Month[];
  readonly onOpen: (categoryId: string | null, month: Month) => void;
}

export function ScenarioGrid({ base, overlay, months, onOpen }: ScenarioGridProperties) {
  const { closed, real, planned, groups, toggle } = useScenarioGrid({ base, overlay, months });
  const columns = { real, planned, onOpen };
  return (
    <div className={clsx('app-table-wrap', styles['scenarioGrid'])}>
      <table className="app-table" aria-label="What each category needs">
        <GridHead months={months} />
        <tbody>
          {groups.map((group) => (
            <GridGroupRows
              key={group.id}
              group={group}
              closed={closed}
              toggle={toggle}
              {...columns}
            />
          ))}
          <GridRow id={null} name="Uncategorised" {...columns} />
        </tbody>
        <GridTotals planned={planned} />
      </table>
    </div>
  );
}
