import { type Properties, BulkEditForm } from './BulkEditForm/BulkEditForm.tsx';
import { useState } from 'react';
import { useBulk } from './useBulk.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { Flex, Typography, Button, Popconfirm } from 'antd';
import { plural } from './plural.ts';
import { EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';

export function BulkActions(properties: Properties) {
  const { selected, onClear } = properties;
  const [editing, setEditing] = useState(false);
  const remove = useBulk({
    mutationFn: (ids: string[]) => unwrap(client.transactions['bulk-delete'].$post({ json: { ids } })),
    done: 'Deleted',
    onDone: onClear,
  });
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
      <Popconfirm
        title={`Delete ${plural(selected.length)}?`}
        description={
          fromBank > 0
            ? `${String(fromBank)} came from the bank and won’t be imported again, so balances will no longer match the bank’s.`
            : undefined
        }
        okText="Delete"
        okButtonProps={{ danger: true }}
        onConfirm={() => {
          remove.mutate(selected.map((transaction) => transaction.id));
        }}
      >
        <Button danger icon={<DeleteOutlined aria-hidden />} loading={remove.isPending}>
          Delete
        </Button>
      </Popconfirm>
      <Button type="text" onClick={onClear}>
        Choose none
      </Button>
      <SlideIn
        open={editing}
        onClose={() => {
          setEditing(false);
        }}
        title={`Edit ${plural(selected.length)}`}
      >
        {editing && (
          <BulkEditForm
            {...properties}
            onDone={() => {
              setEditing(false);
              onClear();
            }}
          />
        )}
      </SlideIn>
    </Flex>
  );
}
