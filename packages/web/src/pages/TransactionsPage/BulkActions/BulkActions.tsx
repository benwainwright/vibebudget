import styles from './BulkActions.module.css';
import { EditOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { BulkDelete } from './BulkDelete.tsx';
import { BulkEditPanel } from './BulkEditPanel.tsx';
import { plural } from './plural.ts';
import type { BulkProperties } from './types.ts';
import { useBulkActions } from './useBulkActions.ts';

export function BulkActions({ selected, context, onClear }: BulkProperties) {
  const { editing, openEditor, closeEditor, remove } = useBulkActions();
  if (selected.length === 0) {
    return null;
  }
  const finishEditing = () => {
    closeEditor();
    onClear();
  };
  return (
    <Flex gap={8} align="center" wrap className={styles['bulkActions']} data-hides-add role="toolbar" aria-label="Chosen transactions">
      <Typography.Text strong>{plural(selected.length)} chosen</Typography.Text>
      <Button icon={<EditOutlined aria-hidden />} onClick={openEditor}>
        Edit
      </Button>
      <BulkDelete remove={remove} selected={selected} />
      <Button type="text" onClick={onClear}>
        Choose none
      </Button>
      <BulkEditPanel open={editing} selected={selected} context={context} onClose={closeEditor} onDone={finishEditing} />
    </Flex>
  );
}
