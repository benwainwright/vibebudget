import { TabBar } from './TabBar/TabBar.tsx';

import { AddButton } from './AddButton/AddButton.tsx';
import { PageContent } from './PageContent/PageContent.tsx';
import { SideBar } from './SideBar/SideBar.tsx';

import { PageHeader } from './PageHeader/PageHeader.tsx';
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
        <SideBar isNarrow={isNarrow} opened={opened} page={page} close={close} warm={warm} shownAccount={shownAccount} />
        {isNarrow && opened && <div className="nav-backdrop" data-testid="nav-backdrop" onClick={close} />}
        <PageContent isNarrow={isNarrow} pathname={pathname} />
      </AppLayout>
      {isNarrow && <AddButton shownAccount={shownAccount} close={close} />}
      {isNarrow && <TabBar close={close} opened={opened} page={page} setOpened={setOpened} />}
    </AppLayout>
  );
}
