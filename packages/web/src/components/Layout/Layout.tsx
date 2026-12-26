import styles from './Layout.module.css';
import { TabBar } from './TabBar.tsx';

import { AddButton } from './AddButton/AddButton.tsx';
import { PageContent } from './PageContent.tsx';
import { Sidebar } from './Sidebar.tsx';

import { TitleSlot } from '#src/components/PageHeader/title-slot.ts';
import { TopBar } from './TopBar.tsx';
import { Layout as AppLayout } from 'antd';

import { useLayout } from './useLayout.ts';

export interface LayoutProperties {
  readonly onSignOut: () => void;
}

export function Layout({ onSignOut }: LayoutProperties) {
  const { opened, setOpened, shownAccount, titleSlot, setTitleSlot, canAdd, ...layout } = useLayout();
  const { isNarrow, close, pathname, page, isFullWidth } = layout;

  return (
    <TitleSlot.Provider value={titleSlot}>
      <AppLayout style={{ minHeight: '100vh' }}>
        <TopBar isNarrow={isNarrow} page={page} setTitleSlot={setTitleSlot} onSignOut={onSignOut} />
        <AppLayout>
          <Sidebar {...layout} opened={opened} shownAccount={shownAccount} onSignOut={onSignOut} />
          {isNarrow && opened && <button type="button" aria-label="Close menu" className={styles['navBackdrop']} onClick={close} />}
          <PageContent isNarrow={isNarrow} canAdd={canAdd} pathname={pathname} isFullWidth={isFullWidth} />
        </AppLayout>
        {canAdd && <AddButton shownAccount={shownAccount} close={close} />}
        {isNarrow && <TabBar close={close} opened={opened} page={page} setOpened={setOpened} />}
      </AppLayout>
    </TitleSlot.Provider>
  );
}
