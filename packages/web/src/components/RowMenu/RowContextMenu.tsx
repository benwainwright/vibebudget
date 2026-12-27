import { RowMenu } from './RowMenu.tsx';
import type { RowMenuItem } from './useRowMenu.ts';
import { useRowContextMenu } from './useRowContextMenu.ts';

interface RowContextMenuProperties {
  readonly items: readonly RowMenuItem[];
}

export function RowContextMenu({ items }: RowContextMenuProperties) {
  const { anchor, menu, closeMenu, showRing } = useRowContextMenu(items);
  return (
    <>
      <span ref={anchor} hidden />
      {menu && <RowMenu menu={menu} closeMenu={closeMenu} showRing={showRing} />}
    </>
  );
}
