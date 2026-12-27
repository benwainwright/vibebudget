import { TransactionDialog } from '#src/components/domain/transactions/TransactionDialog/TransactionDialog.tsx';
import { TagPayee } from '#src/components/features/transactions/TagPayee/TagPayee.tsx';
import { RowMenu } from '#src/components/core/RowMenu/RowMenu.tsx';
import type { useTransactionsPage } from './useTransactionsPage.ts';

type PageDialogProperties = Readonly<
  Pick<ReturnType<typeof useTransactionsPage>, 'dialog' | 'setDialog' | 'menu' | 'closeMenu' | 'showRing' | 'context'>
>;

export function PageDialog({ dialog, setDialog, menu, closeMenu, showRing, context }: PageDialogProperties) {
  const { accounts, categories, actions, tagging, onTagPayee } = context;
  return (
    <>
      {menu && (
        <RowMenu key={`${String(menu.place.left)}-${String(menu.place.top)}`} menu={menu} closeMenu={closeMenu} showRing={showRing} />
      )}
      <TagPayee
        name={tagging}
        onClose={() => {
          onTagPayee(null);
        }}
      />
      <TransactionDialog
        onDialog={setDialog}
        dialog={dialog}
        accounts={accounts}
        categories={categories}
        onSplit={actions.split}
        onClose={() => {
          setDialog(null);
        }}
      />
    </>
  );
}
