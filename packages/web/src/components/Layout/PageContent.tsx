import { Layout as AppLayout } from 'antd';
import { ErrorBoundary } from '#src/components/ErrorBoundary.tsx';
import { AppBadge } from '#src/components/AppBadge/AppBadge.tsx';
import { AutoBudgetNotice } from '#src/components/AutoBudgetNotice/AutoBudgetNotice.tsx';
import { Failed } from '#src/components/Failed.tsx';
import { Outlet } from 'react-router';
import { AddButton } from './AddButton/AddButton.tsx';
import type { Behind } from './behind.ts';
import { MAIN } from './SkipLink.tsx';
import { TAB_BAR_HEIGHT } from './tab-bar-height.ts';
import type { useLayout } from './useLayout.ts';

type PageContentProperties = Behind &
  Readonly<Pick<ReturnType<typeof useLayout>, 'isNarrow' | 'canAdd' | 'pathname' | 'isFullWidth' | 'shownAccount' | 'close'>>;

const GAP = 12;
const ADD_BUTTON_ROOM = 84;

const narrowPadding = (canAdd: boolean) => ({
  padding: GAP,
  paddingBottom: `calc(${String(TAB_BAR_HEIGHT + (canAdd ? ADD_BUTTON_ROOM : GAP))}px + env(safe-area-inset-bottom))`,
});

const PADDING = 24;
const WIDEST_PAGE = 1400;

const widePadding = (isFullWidth: boolean) => ({
  padding: PADDING,
  ...(!isFullWidth && ({ boxSizing: 'border-box', maxWidth: WIDEST_PAGE + PADDING + PADDING } as const)),
});

export function PageContent({ isBehind, isNarrow, canAdd, pathname, isFullWidth, shownAccount, close }: PageContentProperties) {
  return (
    <AppLayout.Content
      id={MAIN}
      tabIndex={-1}
      inert={isBehind}
      style={{ minWidth: 0, ...(isNarrow ? narrowPadding(canAdd) : widePadding(isFullWidth)) }}
    >
      <ErrorBoundary fallback={null}>
        <AutoBudgetNotice />
        <AppBadge />
      </ErrorBoundary>
      <ErrorBoundary fallback={<Failed title="This page couldn’t be shown" />} resetKey={pathname}>
        <Outlet />
      </ErrorBoundary>
      {canAdd && <AddButton shownAccount={shownAccount} close={close} />}
    </AppLayout.Content>
  );
}
