import { BulkEditPanel } from './BulkEditPanel/BulkEditPanel.tsx';
import { BulkDelete } from './BulkDelete/BulkDelete.tsx';
import { useBulkActions } from './useBulkActions.ts';
import { type Properties } from './BulkEditForm/BulkEditForm.tsx';

import { Flex, Typography, Button } from 'antd';
import { plural } from './plural.ts';
import { EditOutlined } from '@ant-design/icons';

export function BulkActions(properties: Properties) {
  const { selected, onClear } = properties;
  const { editing, setEditing, remove } = useBulkActions({ onClear });

  if (selected.length === 0) return null;
  const fromBank = selected.filter((transaction) => transaction.source === 'bank').length;
  return (
    <Flex gap={8} align="center" wrap className="bulk-actions" role="toolbar" aria-label="Chosen transactions">
      <Typography.Text strong>{plural(selected.length)} chosen</Typography.Text>
      <Button
        icon={<EditOutlined aria-hidden />}
        onClick={() => {
          setEditing(true);
        }}
      >
        Edit
      </Button>
      <BulkDelete remove={remove} selected={selected} fromBank={fromBank} />
      <Button type="text" onClick={onClear}>
        Choose none
      </Button>
      <BulkEditPanel editing={editing} setEditing={setEditing} selected={selected} properties={properties} onClear={onClear} />
    </Flex>
  );
}
