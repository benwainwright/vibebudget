import { Layout as AppLayout } from 'antd';
import { ErrorBoundary } from '#src/components/ErrorBoundary.tsx';
import { AutoBudgetNotice } from '#src/components/AutoBudgetNotice/AutoBudgetNotice.tsx';
import { Failed } from '#src/components/Failed.tsx';
import { Outlet } from 'react-router';
import { TAB_BAR_HEIGHT } from './tab-bar-height.ts';
import type { useLayout } from './useLayout.ts';

type PageContentProperties = Readonly<Pick<ReturnType<typeof useLayout>, 'isNarrow' | 'pathname'>>;

const NARROW_PADDING = {
  padding: 12,
  paddingBottom: `calc(${String(TAB_BAR_HEIGHT)}px + 12px + env(safe-area-inset-bottom))`,
};

const WIDE_PADDING = { padding: 24 };

export function PageContent({ isNarrow, pathname }: PageContentProperties) {
  return (
    <AppLayout.Content style={{ minWidth: 0, ...(isNarrow ? NARROW_PADDING : WIDE_PADDING) }}>
      <ErrorBoundary fallback={null}>
        <AutoBudgetNotice />
      </ErrorBoundary>
      <ErrorBoundary fallback={<Failed title="This page couldn’t be shown" />} resetKey={pathname}>
        <Outlet />
      </ErrorBoundary>
    </AppLayout.Content>
  );
}
