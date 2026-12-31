import { MoreMenu } from '#src/components/core/MoreMenu/MoreMenu.tsx';
import type { AccountActionsProperties } from './AccountActions.tsx';
import { listMenuItems } from './menu-items.tsx';
import type { useAccountActions } from './useAccountActions.ts';

type AccountMenuProperties = Readonly<Pick<ReturnType<typeof useAccountActions>, 'choose'> & AccountActionsProperties>;

export function AccountMenu({ choose, account }: AccountMenuProperties) {
  const items = listMenuItems(account).map((item) => ({
    ...item,
    onChoose: () => {
      choose(item.key);
    },
  }));
  return <MoreMenu name={account.name} items={items} />;
}
