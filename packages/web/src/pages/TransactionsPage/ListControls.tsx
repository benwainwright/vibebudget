import { SwitchField } from '#src/components/SwitchField.tsx';
import { ColumnsButton } from '#src/components/TransactionTable/ColumnsButton.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type ListControlsProperties = Readonly<
  Pick<ReturnType<typeof useTransactionsPage>, 'canCollapse' | 'collapse' | 'setCollapse' | 'context' | 'columnChoice'>
>;

export function ListControls({ canCollapse, collapse, setCollapse, context, columnChoice }: ListControlsProperties) {
  return (
    <>
      {canCollapse && <SwitchField label="Collapse transfers" checked={collapse} onChange={setCollapse} />}
      {context.layout === 'table' && <ColumnsButton {...columnChoice} />}
    </>
  );
}
