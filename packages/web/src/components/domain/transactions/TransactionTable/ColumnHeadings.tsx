import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import type { ReactNode } from 'react';
import type { TransactionColumn } from '@budget/core';
import { ColumnHandle } from './ColumnHandle.tsx';
import { ColumnHeading } from './ColumnHeading.tsx';
import type { ColumnHandleInput } from './useColumnHandle.ts';
import type { Sorting } from './SortButton.tsx';
import styles from './TransactionTable.module.css';

interface ColumnHeadingsProperties extends Pick<ColumnHandleInput, 'onDrag' | 'onDone'> {
  readonly columns: readonly TransactionColumn[];
  readonly isResizable: boolean;
  readonly hasMenu: boolean;
  readonly pickAll: ReactNode;
  readonly sorting: Sorting;
}

export function ColumnHeadings({
  columns,
  isResizable,
  hasMenu,
  pickAll,
  sorting,
  onDrag,
  onDone,
}: ColumnHeadingsProperties) {
  return (
    <thead>
      <tr>
        <th className={styles['cPick']}>{pickAll}</th>
        {columns.map((column, index) => {
          const after = isResizable ? columns[index + 1] : undefined;
          return (
            <ColumnHeading key={column} column={column} sorting={sorting}>
              {after && (
                <ColumnHandle
                  isFirst={index === 0}
                  before={column}
                  after={after}
                  onDrag={onDrag}
                  onDone={onDone}
                />
              )}
            </ColumnHeading>
          );
        })}
        {hasMenu && (
          <th className={styles['cAct']}>
            <SpokenOnly>Actions</SpokenOnly>
          </th>
        )}
      </tr>
    </thead>
  );
}
