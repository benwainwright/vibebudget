import { valueFor } from '@budget/core';
import { Button, Checkbox, Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { COLUMN_LABELS, HIDEABLE_COLUMNS } from './columns.ts';
import type { useColumnChoice } from './useColumnChoice.ts';

type ColumnChoicesProperties = Readonly<
  Pick<ReturnType<typeof useColumnChoice>, 'hidden' | 'show' | 'reset'>
>;

export function ColumnChoices({ hidden, show, reset }: ColumnChoicesProperties) {
  return (
    <Flex vertical gap={8} role="group" aria-label="Columns">
      <Muted small>Columns</Muted>
      {HIDEABLE_COLUMNS.map((column) => (
        <Checkbox
          key={column}
          checked={!hidden.includes(column)}
          onChange={(event) => {
            show(column, event.target.checked);
          }}
        >
          {valueFor(COLUMN_LABELS, column)}
        </Checkbox>
      ))}
      <Button size="small" onClick={reset}>
        Reset columns
      </Button>
    </Flex>
  );
}
