import { TransactionDialog } from '../../components/TransactionDialog/TransactionDialog.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type PageDialogProperties = Readonly<Pick<ReturnType<typeof useTransactionsPage>, 'dialog' | 'setDialog' | 'context'>>;

export function PageDialog({ dialog, setDialog, context }: PageDialogProperties) {
  const { accounts, groups, categories, actions } = context;
  return (
    <TransactionDialog
      onDialog={setDialog}
      dialog={dialog}
      accounts={accounts}
      groups={groups}
      categories={categories}
      onSplit={actions.split}
      onClose={() => {
        setDialog(null);
      }}
    />
  );
}
