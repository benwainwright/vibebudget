import { Layout as AppLayout, Divider } from 'antd';
import { OnDark } from './OnDark.tsx';
import { MainMenu } from './MainMenu.tsx';
import { AccountLinks } from './AccountLinks/AccountLinks.tsx';
import { PotsNav } from '#src/components/PotsNav/PotsNav.tsx';
import { TAB_BAR_HEIGHT } from './tab-bar-height.ts';
import type { LayoutProperties } from './Layout.tsx';
import { SignOut } from './SignOut.tsx';
import type { useLayout } from './useLayout.ts';

type SidebarProperties = LayoutProperties &
  Readonly<Pick<ReturnType<typeof useLayout>, 'isNarrow' | 'opened' | 'page' | 'close' | 'warm' | 'shownAccount'>>;

const OVER_PAGE = {
  position: 'fixed',
  top: 'var(--top-bar)',
  bottom: `calc(${String(TAB_BAR_HEIGHT)}px + env(safe-area-inset-bottom))`,
  left: 0,
  zIndex: 20,
  overscrollBehavior: 'contain',
} as const;

const BESIDE_PAGE = {
  position: 'sticky',
  top: 'var(--top-bar)',
  alignSelf: 'flex-start',
  height: 'calc(100vh - var(--top-bar))',
  overscrollBehavior: 'contain',
} as const;

export function Sidebar({ isNarrow, opened, page, close, warm, shownAccount, onSignOut }: SidebarProperties) {
  return (
    <AppLayout.Sider
      width={260}
      collapsedWidth={0}
      collapsed={isNarrow && !opened}
      trigger={null}
      style={{ overflowY: 'auto', ...(isNarrow ? OVER_PAGE : BESIDE_PAGE) }}
    >
      <OnDark>
        <div style={{ padding: 8 }}>
          <MainMenu page={page} close={close} warm={warm} />
          <Divider titlePlacement="start" plain style={{ margin: '12px 0 8px' }}>
            Accounts
          </Divider>
          <AccountLinks shownAccount={shownAccount} close={close} />
          <PotsNav onNavigate={close} />
          {isNarrow && (
            <>
              <Divider style={{ margin: '12px 0 8px' }} />
              <SignOut onSignOut={onSignOut} />
            </>
          )}
        </div>
      </OnDark>
    </AppLayout.Sider>
  );
}
