import { valueFor } from '@budget/core';
import { TableOutlined } from '@ant-design/icons';
import { Button, Checkbox, Flex, Popover } from 'antd';
import { COLUMN_LABELS, HIDEABLE_COLUMNS } from './columns.ts';
import type { useColumnChoice } from './useColumnChoice.ts';

type ColumnsButtonProperties = Readonly<Pick<ReturnType<typeof useColumnChoice>, 'hidden' | 'show' | 'reset'>>;

export function ColumnsButton({ hidden, show, reset }: ColumnsButtonProperties) {
  const choices = (
    <Flex vertical gap={8}>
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
  return (
    <Popover trigger="click" placement="bottomRight" content={choices}>
      <Button icon={<TableOutlined aria-hidden />} style={{ marginLeft: 'auto' }}>
        Columns
      </Button>
    </Popover>
  );
}
