import { Layout as AppLayout } from 'antd';
import { OnDark } from './OnDark.tsx';
import { TAB_BAR_HEIGHT } from './tab-bar-height.ts';
import type { LayoutProperties } from './Layout.tsx';
import { useSidebar } from './useSidebar.ts';
import type { useLayout } from './useLayout.ts';
import { SidebarLinks } from './SidebarLinks.tsx';

export type SidebarProperties = LayoutProperties &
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

export function Sidebar({ isNarrow, opened, close, ...links }: SidebarProperties) {
  const isShut = isNarrow && !opened;
  const { menu, closeOnEscape } = useSidebar({ isShut, isOverPage: isNarrow, close });
  return (
    <AppLayout.Sider
      ref={menu}
      tabIndex={-1}
      inert={isShut}
      onKeyDown={closeOnEscape}
      width={260}
      collapsedWidth={0}
      collapsed={isShut}
      trigger={null}
      style={{ overflowY: 'auto', ...(isNarrow ? OVER_PAGE : BESIDE_PAGE) }}
    >
      <OnDark>
        <SidebarLinks {...links} isNarrow={isNarrow} close={close} />
      </OnDark>
    </AppLayout.Sider>
  );
}
