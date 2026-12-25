import { hasText } from '@budget/core';
import styles from './AddButton.module.css';
import { PanelLink } from '#src/components/PanelLink.tsx';
import { PlusOutlined } from '@ant-design/icons';
import type { useLayout } from '#src/components/Layout/useLayout.ts';

type AddButtonProperties = Readonly<Pick<ReturnType<typeof useLayout>, 'shownAccount' | 'close'>>;

export function AddButton({ shownAccount, close }: AddButtonProperties) {
  return (
    <PanelLink
      to={hasText(shownAccount) ? `/add?account=${shownAccount}` : '/add'}
      className={styles['fab']}
      aria-label="Add a transaction"
      onClick={close}
    >
      <PlusOutlined aria-hidden />
    </PanelLink>
  );
}
