import { Layout as AppLayout } from 'antd';
import styles from './Layout.module.css';
import type { LayoutProperties } from './Layout.tsx';
import { OnDark } from './OnDark.tsx';
import { SignOut } from './SignOut.tsx';
import type { useLayout } from './useLayout.ts';

type TopBarProperties = LayoutProperties & Readonly<Pick<ReturnType<typeof useLayout>, 'isNarrow' | 'page' | 'setTitleSlot'>>;

export function TopBar({ isNarrow, page, setTitleSlot, onSignOut }: TopBarProperties) {
  return (
    <AppLayout.Header className={styles['topBar']}>
      {isNarrow ? (
        <>
          <div ref={setTitleSlot} className={styles['titleSlot']} />
          <span className={styles['barTitle']}>{page?.label}</span>
        </>
      ) : (
        <OnDark>
          <span className={styles['barTitle']}>Budget</span>
          <SignOut onSignOut={onSignOut} />
        </OnDark>
      )}
    </AppLayout.Header>
  );
}
