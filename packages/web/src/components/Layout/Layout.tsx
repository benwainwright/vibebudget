import styles from './Layout.module.css';
import { TabBar } from './TabBar.tsx';

import { AddButton } from './AddButton/AddButton.tsx';
import { PageContent } from './PageContent.tsx';
import { Sidebar } from './Sidebar.tsx';

import { PageHeader } from './PageHeader.tsx';
import { Layout as AppLayout } from 'antd';

import { useLayout } from './useLayout.ts';

export interface LayoutProperties {
  readonly onSignOut: () => void;
}

export function Layout({ onSignOut }: LayoutProperties) {
  const { isNarrow, opened, setOpened, close, pathname, shownAccount, page, warm } = useLayout();

  return (
    <AppLayout style={{ minHeight: '100vh' }}>
      <PageHeader onSignOut={onSignOut} />
      <AppLayout>
        <Sidebar isNarrow={isNarrow} opened={opened} page={page} close={close} warm={warm} shownAccount={shownAccount} />
        {isNarrow && opened && <button type="button" aria-label="Close menu" className={styles['navBackdrop']} onClick={close} />}
        <PageContent isNarrow={isNarrow} pathname={pathname} />
      </AppLayout>
      {isNarrow && <AddButton shownAccount={shownAccount} close={close} />}
      {isNarrow && <TabBar close={close} opened={opened} page={page} setOpened={setOpened} />}
    </AppLayout>
  );
}
