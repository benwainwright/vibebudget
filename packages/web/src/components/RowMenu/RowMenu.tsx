import { Dropdown } from 'antd';
import { clsx } from 'clsx';
import styles from './RowMenu.module.css';
import type { useRowMenu } from './useRowMenu.ts';

interface RowMenuProperties extends Pick<ReturnType<typeof useRowMenu>, 'closeMenu' | 'showRing'> {
  readonly menu: NonNullable<ReturnType<typeof useRowMenu>['menu']>;
}

export function RowMenu({ menu, closeMenu, showRing }: Readonly<RowMenuProperties>) {
  const items = menu.items.map(({ onClick, ...item }) => ({
    ...item,
    onClick: () => {
      closeMenu();
      onClick();
    },
  }));
  return (
    <Dropdown
      open
      autoFocus
      trigger={['click']}
      placement="bottomLeft"
      rootClassName={clsx(!menu.isRinged && styles['ringless'])}
      onOpenChange={closeMenu}
      menu={{ items, onKeyDown: showRing }}
    >
      <span style={{ position: 'fixed', width: 1, height: 1, ...menu.place }} />
    </Dropdown>
  );
}
