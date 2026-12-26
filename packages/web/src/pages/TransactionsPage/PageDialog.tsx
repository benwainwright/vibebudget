import { TransactionDialog } from '#src/components/TransactionDialog/TransactionDialog.tsx';
import { TransactionMenu } from '#src/components/TransactionRow/TransactionMenu/TransactionMenu.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type PageDialogProperties = Readonly<
  Pick<ReturnType<typeof useTransactionsPage>, 'dialog' | 'setDialog' | 'menu' | 'closeMenu' | 'context'>
>;

export function PageDialog({ dialog, setDialog, menu, closeMenu, context }: PageDialogProperties) {
  const { accounts, groups, categories, actions } = context;
  return (
    <>
      {menu && (
        <TransactionMenu
          key={`${menu.transaction.id}-${String(menu.place.left)}-${String(menu.place.top)}`}
          menu={menu}
          closeMenu={closeMenu}
          onDialog={setDialog}
        />
      )}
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
    </>
  );
}
