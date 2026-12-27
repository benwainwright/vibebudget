import { Divider } from 'antd';
import { PotsNav } from '#src/components/features/frame/PotsNav/PotsNav.tsx';
import { AccountLinks } from './AccountLinks/AccountLinks.tsx';
import { MainMenu } from './MainMenu.tsx';
import { NavHeading } from './NavHeading.tsx';
import type { SidebarProperties } from './Sidebar.tsx';
import { SignOut } from './SignOut.tsx';

export function SidebarLinks({
  isNarrow,
  page,
  close,
  warm,
  shownAccount,
  onSignOut,
}: Omit<SidebarProperties, 'opened'>) {
  return (
    <div style={{ padding: 8 }}>
      <MainMenu page={page} close={close} warm={warm} />
      <nav aria-label="Accounts and pots">
        <NavHeading>Accounts</NavHeading>
        <AccountLinks shownAccount={shownAccount} close={close} />
        <PotsNav onNavigate={close} />
      </nav>
      {isNarrow && (
        <>
          <Divider style={{ margin: '12px 0 8px' }} />
          <SignOut onSignOut={onSignOut} />
        </>
      )}
    </div>
  );
}
