import { Dropdown } from 'antd';
import type { useRowMenu } from './useRowMenu.ts';

interface RowMenuProperties extends Pick<ReturnType<typeof useRowMenu>, 'closeMenu'> {
  readonly menu: NonNullable<ReturnType<typeof useRowMenu>['menu']>;
}

export function RowMenu({ menu, closeMenu }: Readonly<RowMenuProperties>) {
  const items = menu.items.map(({ onClick, ...item }) => ({
    ...item,
    onClick: () => {
      closeMenu();
      onClick();
    },
  }));
  return (
    <Dropdown open autoFocus trigger={['click']} placement="bottomLeft" onOpenChange={closeMenu} menu={{ items }}>
      <span style={{ position: 'fixed', width: 1, height: 1, ...menu.place }} />
    </Dropdown>
  );
}
