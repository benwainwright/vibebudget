import type { MouseEvent } from 'react';
import type { MenuPlace, RowMenuItem } from './useRowMenu.ts';

interface OpensMenuInput {
  readonly items: readonly RowMenuItem[];
  readonly context: {
    readonly hasMouse: boolean;
    readonly onMenu: (items: readonly RowMenuItem[], place: MenuPlace) => void;
  };
}

export function buildOpensMenu({ items, context }: OpensMenuInput) {
  if (!context.hasMouse) {
    return {};
  }
  return {
    onContextMenu: (event: MouseEvent<HTMLElement>) => {
      if (!(event.target instanceof Node) || !event.currentTarget.contains(event.target)) {
        return;
      }
      event.preventDefault();
      context.onMenu(items, { left: event.clientX, top: event.clientY });
    },
  };
}
