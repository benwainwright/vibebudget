import { Layout as AppLayout } from 'antd';
import { ErrorBoundary } from '#src/components/core/ErrorBoundary.tsx';
import { AppBadge } from '#src/components/features/frame/AppBadge/AppBadge.tsx';
import { AutoBudgetNotice } from '#src/components/features/frame/AutoBudgetNotice/AutoBudgetNotice.tsx';
import { Failed } from '#src/components/core/Failed.tsx';
import { Outlet } from 'react-router';
import { AddButton } from './AddButton/AddButton.tsx';
import type { Behind } from './behind.ts';
import { MAIN } from './SkipLink.tsx';
import type { useLayout } from './useLayout.ts';

type PageContentProperties = Behind &
  Readonly<
    Pick<
      ReturnType<typeof useLayout>,
      'isNarrow' | 'canAdd' | 'pathname' | 'isFullWidth' | 'shownAccount' | 'close'
    >
  >;

const GAP = 12;

const narrowPadding = (canAdd: boolean) => ({
  padding: GAP,
  paddingBottom: `calc(var(--tab-bar) + ${canAdd ? 'var(--add-button-room)' : '12px'})`,
});

const PADDING = 24;
const WIDEST_PAGE = 1400;

const widePadding = (isFullWidth: boolean) => ({
  padding: PADDING,
  ...(!isFullWidth &&
    ({ boxSizing: 'border-box', maxWidth: WIDEST_PAGE + PADDING + PADDING } as const)),
});

export function PageContent({
  isBehind,
  isNarrow,
  canAdd,
  pathname,
  isFullWidth,
  shownAccount,
  close,
}: PageContentProperties) {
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
