import styles from './ScenarioGrid.module.css';
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { required, sum } from '@budget/core';
import { cell, whole } from '#src/lib/format.ts';
import { GridRow } from './GridRow.tsx';
import type { ScenarioGridProperties } from './ScenarioGrid.tsx';
import type { Grid, GridGroup } from './useScenarioGrid.ts';

interface GridGroupRowsProperties extends Pick<Grid, 'closed' | 'toggle' | 'real' | 'planned'>, Pick<ScenarioGridProperties, 'onOpen'> {
  readonly group: GridGroup;
}

export function GridGroupRows({ group, closed, toggle, real, planned, onOpen }: Readonly<GridGroupRowsProperties>) {
  const isOpen = !closed.has(group.id);
  return (
    <>
      <tr className="app-table-group">
        <td className="sticky-left">
          <button
            type="button"
            className="group-toggle"
            aria-expanded={isOpen}
            onClick={() => {
              toggle(group.id);
            }}
          >
            {isOpen ? <DownOutlined aria-hidden /> : <RightOutlined aria-hidden />}
            <span className={styles['scenarioName']}>{group.name}</span>
          </button>
        </td>
        {planned.map(({ month, cells }) => (
          <td key={month} className="num">
            {cell(sum(group.categories.map(({ id }) => required(cells.get(id)).need)), whole)}
          </td>
        ))}
      </tr>
      {isOpen &&
        group.categories.map(({ id, name }) => <GridRow key={id} id={id} name={name} real={real} planned={planned} onOpen={onOpen} />)}
    </>
  );
}
