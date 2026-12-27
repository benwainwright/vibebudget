import { Layout as AppLayout } from 'antd';
import { OfflineStatus } from '#src/offline/OfflineStatus/OfflineStatus.tsx';
import styles from './Layout.module.css';
import type { LayoutProperties } from './Layout.tsx';
import type { Behind } from './behind.ts';
import { OnDark } from './OnDark.tsx';
import { SignOut } from './SignOut.tsx';
import type { useLayout } from './useLayout.ts';

type TopBarProperties = LayoutProperties &
  Behind &
  Readonly<Pick<ReturnType<typeof useLayout>, 'isNarrow' | 'page' | 'setTitleSlot'>>;

export function TopBar({ isBehind, isNarrow, page, setTitleSlot, onSignOut }: TopBarProperties) {
  return (
    <AppLayout.Header inert={isBehind} className={styles['topBar']}>
      {isNarrow && <div ref={setTitleSlot} className={styles['titleSlot']} />}
      <span className={styles['barTitle']}>{isNarrow ? page?.label : 'Budget'}</span>
      <OfflineStatus />
      {!isNarrow && (
        <OnDark>
          <SignOut onSignOut={onSignOut} />
        </OnDark>
      )}
    </AppLayout.Header>
  );
}
