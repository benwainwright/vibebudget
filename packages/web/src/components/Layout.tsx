import {
  AppstoreOutlined,
  BankOutlined,
  BarChartOutlined,
  FilterOutlined,
  HomeOutlined,
  LogoutOutlined,
  MenuOutlined,
  ScheduleOutlined,
  SwapOutlined,
  TeamOutlined,
  UnorderedListOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Divider, Grid, Layout as AntLayout, Menu, Typography, theme } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { prefetchEverything, queries, ROUTE_DATA, useAccounts } from '../queries.ts';
import { Amount } from '../ui.tsx';
import { PotsNav } from './PotsNav.tsx';

/** A link in the sidebar, with something on the right such as a balance. */
export function SideLink({
  to,
  active,
  label,
  right,
  onClick,
  onMouseEnter,
}: {
  to: string;
  active: boolean;
  label: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  onMouseEnter?: () => void;
}) {
  const { token } = theme.useToken();
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: 8,
        padding: '6px 12px',
        borderRadius: token.borderRadius,
        color: token.colorText,
        background: active ? token.controlItemBgActive : undefined,
      }}
    >
      <span>{label}</span>
      {right}
    </Link>
  );
}

const PAGES = [
  { to: '/', label: 'Home', icon: <HomeOutlined aria-hidden /> },
  { to: '/budget', label: 'Budget', icon: <WalletOutlined aria-hidden /> },
  { to: '/accounts', label: 'Accounts', icon: <BankOutlined aria-hidden /> },
  { to: '/transactions', label: 'Transactions', icon: <UnorderedListOutlined aria-hidden /> },
  { to: '/rules', label: 'Rules', icon: <FilterOutlined aria-hidden /> },
  { to: '/payees', label: 'Payees', icon: <TeamOutlined aria-hidden /> },
  { to: '/scheduled', label: 'Scheduled', icon: <ScheduleOutlined aria-hidden /> },
  { to: '/categories', label: 'Categories', icon: <AppstoreOutlined aria-hidden /> },
  { to: '/reports', label: 'Reports', icon: <BarChartOutlined aria-hidden /> },
  { to: '/data', label: 'Import and export', icon: <SwapOutlined aria-hidden /> },
];

export function Layout({ onSignOut }: { onSignOut: () => void }) {
  const screens = Grid.useBreakpoint();
  const narrow = screens.md === false;
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  const accounts = useAccounts();
  const queryClient = useQueryClient();
  const location = useLocation();
  const { token } = theme.useToken();
  // Only the account whose transactions are showing is highlighted.
  const shownAccount = location.pathname === '/transactions' ? new URLSearchParams(location.search).get('accountId') : null;
  const page = PAGES.filter((item) => (item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to))).pop();

  // Load every page's data up front, so moving around the app never waits on the network.
  useEffect(() => {
    void prefetchEverything(queryClient);
  }, [queryClient]);

  // Pointing at a link refreshes that page's data if it has gone stale.
  const warm = (to: string) => () => void Promise.all((ROUTE_DATA[to] as (client: typeof queryClient) => Promise<unknown>[])(queryClient));

  return (
    <AntLayout style={{ minHeight: '100vh' }}>
      <AntLayout.Header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: token.colorBgContainer,
          borderBottom: `1px solid ${token.colorBorderSecondary}`,
          padding: '0 16px',
          position: 'sticky',
          top: 0,
          zIndex: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {narrow && (
            <Button type="text" icon={<MenuOutlined aria-hidden />} aria-label="Toggle navigation" onClick={() => setOpened(!opened)} />
          )}
          <Typography.Title level={3} style={{ margin: 0 }}>
            Budget
          </Typography.Title>
        </div>
        <Button type="text" icon={<LogoutOutlined aria-hidden />} onClick={onSignOut}>
          Sign out
        </Button>
      </AntLayout.Header>
      <AntLayout>
        <AntLayout.Sider
          width={260}
          collapsedWidth={0}
          collapsed={narrow && !opened}
          trigger={null}
          theme="light"
          style={{
            borderRight: `1px solid ${token.colorBorderSecondary}`,
            overflowY: 'auto',
            // On a phone the menu slides over the page rather than squeezing it.
            ...(narrow ? { position: 'fixed', top: 64, bottom: 0, left: 0, zIndex: 20 } : {}),
          }}
        >
          <div style={{ padding: 8 }}>
            <nav aria-label="Main">
              <Menu
                mode="inline"
                style={{ borderInlineEnd: 'none' }}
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
                ?.filter((account) => !account.closed && !account.hidden)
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
        </AntLayout.Sider>
        {narrow && opened && <div className="nav-backdrop" data-testid="nav-backdrop" onClick={close} />}
        <AntLayout.Content style={{ padding: narrow ? 12 : 24, minWidth: 0 }}>
          <Outlet />
        </AntLayout.Content>
      </AntLayout>
    </AntLayout>
  );
}
