import {
  HomeOutlined,
  WalletOutlined,
  BankOutlined,
  UnorderedListOutlined,
  LineChartOutlined,
  BarChartOutlined,
  HistoryOutlined,
  SettingOutlined,
  LogoutOutlined,
  PlusOutlined,
  EllipsisOutlined,
} from '@ant-design/icons';
import { Grid, Layout as AntLayout, Typography, Button, Menu, Divider } from 'antd';
import { useState, useEffect } from 'react';
import { useAccounts } from '../../queries/use-queries.ts';
import { useQueryClient } from '@tanstack/react-query';
import { useLocation, Link, Outlet } from 'react-router';
import { prefetchEverything, ROUTE_DATA } from '../../queries/route-data.ts';
import { valueIfKnown } from '@budget/core';
import { OnDark } from './OnDark/OnDark.tsx';
import { SideLink } from '../SideLink/SideLink.tsx';
import { queries } from '../../queries/queries.ts';
import { Amount } from '../Amount/Amount.tsx';
import { PotsNav } from '../PotsNav/PotsNav.tsx';
import { ErrorBoundary } from '../ErrorBoundary/ErrorBoundary.tsx';
import { AutoBudgetNotice } from '../AutoBudgetNotice/AutoBudgetNotice.tsx';
import { Failed } from '../Failed/Failed.tsx';
import { PanelLink } from '../PanelLink/PanelLink.tsx';

const PAGES = [
  { to: '/', label: 'Home', icon: <HomeOutlined aria-hidden /> },
  { to: '/budget', label: 'Budget', icon: <WalletOutlined aria-hidden /> },
  { to: '/accounts', label: 'Accounts', icon: <BankOutlined aria-hidden /> },
  { to: '/transactions', label: 'Transactions', icon: <UnorderedListOutlined aria-hidden /> },
  { to: '/forecast', label: 'Forecast', icon: <LineChartOutlined aria-hidden /> },
  { to: '/reports', label: 'Reports', icon: <BarChartOutlined aria-hidden /> },
  { to: '/history', label: 'History', icon: <HistoryOutlined aria-hidden /> },
  { to: '/settings', label: 'Settings', icon: <SettingOutlined aria-hidden /> },
];

const TABS = new Set(['/', '/budget', '/transactions', '/accounts']);

const TAB_BAR_HEIGHT = 56;

export function Layout({ onSignOut }: { onSignOut: () => void }) {
  const screens = Grid.useBreakpoint();
  const isNarrow = screens.md === false;
  const [opened, setOpened] = useState(false);
  const close = () => {
    setOpened(false);
  };
  const accounts = useAccounts();
  const queryClient = useQueryClient();
  const location = useLocation();
  const shownAccount = location.pathname === '/transactions' ? new URLSearchParams(location.search).get('accountId') : null;
  const page = PAGES.filter((item) => (item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to))).pop();

  useEffect(() => {
    void prefetchEverything(queryClient);
  }, [queryClient]);

  const warm = (to: string) => () =>
    void Promise.all((valueIfKnown(ROUTE_DATA, to) as (client: typeof queryClient) => Promise<unknown>[])(queryClient));

  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <AntLayout.Header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 16px',
          paddingTop: 'env(safe-area-inset-top)',
          height: 'calc(64px + env(safe-area-inset-top))',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <OnDark>
          <Typography.Title level={3} style={{ margin: 0 }}>
            Budget
          </Typography.Title>
          <Button type="text" icon={<LogoutOutlined aria-hidden />} onClick={onSignOut}>
            Sign out
          </Button>
        </OnDark>
      </AntLayout.Header>
      <AntLayout>
        <AntLayout.Sider
          width={260}
          collapsedWidth={0}
          collapsed={isNarrow && !opened}
          trigger={null}
          style={{
            overflowY: 'auto',
            ...(isNarrow && {
              position: 'fixed',
              top: 'calc(64px + env(safe-area-inset-top))',
              bottom: `calc(${String(TAB_BAR_HEIGHT)}px + env(safe-area-inset-bottom))`,
              left: 0,
              zIndex: 20,
              overscrollBehavior: 'contain',
            }),
          }}
        >
          <OnDark>
            <div style={{ padding: 8 }}>
              <nav aria-label="Main">
                <Menu
                  mode="inline"
                  theme="dark"
                  style={{ borderInlineEnd: 'none', background: 'transparent' }}
                  selectedKeys={page ? [page.to] : []}
                  items={PAGES.map((item) => ({
                    key: item.to,
                    icon: item.icon,
                    label: (
                      <Link to={item.to} onClick={close} onMouseEnter={warm(item.to)} onFocus={warm(item.to)}>
                        {item.label}
                      </Link>
                    ),
                  }))}
                />
              </nav>
              <Divider titlePlacement="start" plain style={{ margin: '12px 0 8px' }}>
                Accounts
              </Divider>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                {accounts.data
                  ?.filter((account) => !account.closed && !account.hidden && !account.pot)
                  .map((account) => (
                    <SideLink
                      key={account.id}
                      to={`/transactions?accountId=${account.id}`}
                      active={account.id === shownAccount}
                      label={account.name}
                      onClick={close}
                      onMouseEnter={() => void queryClient.prefetchInfiniteQuery(queries.transactions({ accountId: account.id }))}
                      right={<Amount value={account.balance} currency={account.currency} />}
                    />
                  ))}
              </div>
              <PotsNav onNavigate={close} />
            </div>
          </OnDark>
        </AntLayout.Sider>
        {isNarrow && opened && <div className="nav-backdrop" data-testid="nav-backdrop" onClick={close} />}
        <AntLayout.Content
          style={{
            padding: isNarrow ? 12 : 24,
            paddingBottom: isNarrow ? `calc(${String(TAB_BAR_HEIGHT + 12)}px + env(safe-area-inset-bottom))` : 24,
            minWidth: 0,
          }}
        >
          <ErrorBoundary fallback={null}>
            <AutoBudgetNotice />
          </ErrorBoundary>
          <ErrorBoundary fallback={<Failed title="This page couldn’t be shown" />} resetKey={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </AntLayout.Content>
      </AntLayout>
      {isNarrow && (
        <PanelLink
          to={shownAccount ? `/add?account=${shownAccount}` : '/add'}
          className="fab"
          aria-label="Add a transaction"
          onClick={close}
        >
          <PlusOutlined aria-hidden />
        </PanelLink>
      )}
      {isNarrow && (
        <nav aria-label="Tabs" className="tab-bar" style={{ height: `calc(${String(TAB_BAR_HEIGHT)}px + env(safe-area-inset-bottom))` }}>
          {PAGES.filter((item) => TABS.has(item.to)).map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={close}
              aria-current={!opened && page?.to === item.to ? 'page' : undefined}
              className="tab-bar-item"
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          ))}
          <button
            type="button"
            className="tab-bar-item"
            aria-expanded={opened}
            aria-current={opened || (page !== undefined && !TABS.has(page.to)) ? 'page' : undefined}
            onClick={() => {
              setOpened(!opened);
            }}
          >
            <EllipsisOutlined aria-hidden />
            <span>More</span>
          </button>
        </nav>
      )}
    </AntLayout>
  );
}
