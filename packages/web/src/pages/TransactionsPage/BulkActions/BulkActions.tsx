import styles from './BulkActions.module.css';
import { EditOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import { BulkDelete } from './BulkDelete.tsx';
import { BulkEditPanel } from './BulkEditPanel.tsx';
import { plural } from './plural.ts';
import type { BulkProperties } from './types.ts';
import type { RowContext } from '#src/components/TransactionRow/row-context.ts';
import { PickAll } from '#src/pages/TransactionsPage/PickAll.tsx';
import type { useTransactionsPage } from '#src/pages/TransactionsPage/useTransactionsPage.ts';
import { useBulkActions } from './useBulkActions.ts';

interface BulkActionsProperties extends BulkProperties, Pick<ReturnType<typeof useTransactionsPage>, 'shownRows' | 'pick'> {
  readonly context: RowContext;
}

export function BulkActions({ selected, shownRows, pick, context, onClear }: Readonly<BulkActionsProperties>) {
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
      {context.layout === 'phone' && <PickAll selected={selected} shownRows={shownRows} pick={pick} />}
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
