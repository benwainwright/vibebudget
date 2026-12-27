import styles from './Layout.module.css';
import { TabBar } from './TabBar.tsx';

import { PageContent } from './PageContent.tsx';
import { SkipLink } from './SkipLink.tsx';
import { Sidebar } from './Sidebar.tsx';

import { Announcer } from '#src/components/core/Announcer/Announcer.tsx';
import { TitleSlot } from '#src/components/core/PageHeader/title-slot.ts';
import { NotLoadedNotice } from '#src/offline/NotLoadedNotice/NotLoadedNotice.tsx';
import { SignOutWarning } from './SignOutWarning/SignOutWarning.tsx';
import { useSignOutWarning } from './SignOutWarning/useSignOutWarning.ts';
import { TopBar } from './TopBar.tsx';
import { Layout as AppLayout } from 'antd';

import { useLayout } from './useLayout.ts';

export interface LayoutProperties {
  readonly onSignOut: () => void;
}

export function Layout({ onSignOut }: LayoutProperties) {
  const { opened, setOpened, shownAccount, titleSlot, setTitleSlot, canAdd, ...layout } =
    useLayout();
  const { toLose, askToSignOut, stay } = useSignOutWarning(onSignOut);
  const { isNarrow, close, page } = layout;
  const isMenuOver = isNarrow && opened;

  return (
    <TitleSlot.Provider value={titleSlot}>
      <SkipLink />
      <AppLayout style={{ minHeight: '100vh' }}>
        <TopBar
          isBehind={isMenuOver}
          isNarrow={isNarrow}
          page={page}
          setTitleSlot={setTitleSlot}
          onSignOut={askToSignOut}
        />
        <NotLoadedNotice />
        <SignOutWarning toLose={toLose} onSignOut={onSignOut} onStay={stay} />
        <AppLayout hasSider>
          <Sidebar
            {...layout}
            opened={opened}
            shownAccount={shownAccount}
            onSignOut={askToSignOut}
          />
          {isMenuOver && (
            <button
              type="button"
              aria-label="Close menu"
              className={styles['navBackdrop']}
              onClick={close}
            />
          )}
          <PageContent
            {...layout}
            isBehind={isMenuOver}
            canAdd={canAdd}
            shownAccount={shownAccount}
          />
        </AppLayout>
        {isNarrow && <TabBar close={close} opened={opened} page={page} setOpened={setOpened} />}
      </AppLayout>
      <Announcer />
    </TitleSlot.Provider>
  );
}
