import { EditOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import { SelectionBar } from '#src/components/core/SelectionBar/SelectionBar.tsx';
import { PickAll } from '#src/components/core/PickAll.tsx';
import { isKeptByBank } from '#src/components/domain/transactions/is-kept-by-bank.ts';
import { listIdsOf } from '#src/lib/ids-of.ts';
import { BulkDelete } from './BulkDelete.tsx';
import { BulkEditPanel } from './BulkEditPanel.tsx';
import type { BulkProperties } from './types.ts';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import type { useTransactionsPage } from '#src/pages/TransactionsPage/useTransactionsPage.ts';
import { useBulkActions } from './useBulkActions.ts';

interface BulkActionsProperties extends BulkProperties, Pick<ReturnType<typeof useTransactionsPage>, 'shownRows' | 'pick'> {
  readonly context: RowContext;
}

export function BulkActions({ selected, shownRows, pick, context, onClear }: Readonly<BulkActionsProperties>) {
  const { editing, openEditor, closeEditor, ...deleting } = useBulkActions();
  const deletable = selected.filter((transaction) => !isKeptByBank(transaction, context.accounts));
  const finishEditing = () => {
    closeEditor();
    onClear();
  };
  return (
    <SelectionBar
      label="Chosen transactions"
      count={selected.length}
      onClear={onClear}
      pickAll={context.layout !== 'table' && <PickAll shown={listIdsOf(shownRows)} picked={listIdsOf(selected)} pick={pick} />}
    >
      <Button icon={<EditOutlined aria-hidden />} onClick={openEditor}>
        Edit
      </Button>
      {deletable.length > 0 && <BulkDelete {...deleting} deletable={deletable} kept={selected.length - deletable.length} />}
      <BulkEditPanel open={editing} selected={selected} context={context} onClose={closeEditor} onDone={finishEditing} />
    </SelectionBar>
  );
}
