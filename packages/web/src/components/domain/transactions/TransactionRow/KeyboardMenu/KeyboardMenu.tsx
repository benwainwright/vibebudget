import type { RowMenuItem } from '#src/components/core/RowMenu/useRowMenu.ts';
import { MenuButton } from '#src/components/domain/transactions/TransactionRow/MenuButton.tsx';
import type { RowContext } from '#src/components/domain/transactions/TransactionRow/row-context.ts';
import styles from './KeyboardMenu.module.css';

interface KeyboardMenuProperties {
  readonly payee: string;
  readonly items: readonly RowMenuItem[];
  readonly context: Pick<RowContext, 'hasMouse' | 'onMenu'>;
}

export function KeyboardMenu({ context, ...menu }: KeyboardMenuProperties) {
  return context.hasMouse && <MenuButton {...menu} context={context} className={styles['menu']} />;
}
