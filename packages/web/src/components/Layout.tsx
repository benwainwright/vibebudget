import {
  AppstoreOutlined,
  BankOutlined,
  BarChartOutlined,
  FilterOutlined,
  HomeOutlined,
  EllipsisOutlined,
  PlusOutlined,
  LogoutOutlined,
  ScheduleOutlined,
  SwapOutlined,
  TeamOutlined,
  UnorderedListOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { useQueryClient } from '@tanstack/react-query';
import { Button, ConfigProvider, Divider, Grid, Layout as AntLayout, Menu, Typography, theme } from 'antd';
import { useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { prefetchEverything, queries, ROUTE_DATA, useAccounts } from '../queries.ts';
import { Amount } from '../ui.tsx';
import { AutoBudgetNotice } from './AutoBudgetNotice.tsx';
import { ErrorBoundary, Failed } from './ErrorBoundary.tsx';
import { PotsNav } from './PotsNav.tsx';
import { PanelLink } from './SlideIn.tsx';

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
        // As the menu above shows the page you're on.
        color: active ? token.colorTextLightSolid : token.colorText,
        background: active ? token.colorPrimary : undefined,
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

/** Text and controls on the dark header and sidebar, as Ant Design's layout has them. */
function OnDark({ children }: { children: ReactNode }) {
  return <ConfigProvider theme={{ algorithm: theme.darkAlgorithm }}>{children}</ConfigProvider>;
}

/** The pages with a tab of their own along the bottom on a phone; the rest are under More. */
const TABS = ['/', '/budget', '/transactions', '/accounts'];
/** How tall the phone's tab bar is, above the home indicator. */
const TAB_BAR_HEIGHT = 56;

export function Layout({ onSignOut }: { onSignOut: () => void }) {
  const screens = Grid.useBreakpoint();
  const narrow = screens.md === false;
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  const accounts = useAccounts();
  const queryClient = useQueryClient();
  const location = useLocation();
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
          padding: '0 16px',
          // Clear of the notch when it runs as an app.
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
          collapsed={narrow && !opened}
          trigger={null}
          style={{
            overflowY: 'auto',
            // On a phone the menu slides over the page, above the tab bar, rather than squeezing it.
            ...(narrow
              ? {
                  position: 'fixed',
                  top: 'calc(64px + env(safe-area-inset-top))',
                  bottom: `calc(${TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom))`,
                  left: 0,
                  zIndex: 20,
                  overscrollBehavior: 'contain',
                }
              : {}),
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
                  // Pots have their own list, below.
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
        {narrow && opened && <div className="nav-backdrop" data-testid="nav-backdrop" onClick={close} />}
        <AntLayout.Content
          style={{
            padding: narrow ? 12 : 24,
            // Room for the tab bar, and the home indicator below it.
            paddingBottom: narrow ? `calc(${TAB_BAR_HEIGHT + 12}px + env(safe-area-inset-bottom))` : 24,
            minWidth: 0,
          }}
        >
          {/* A notice or page that can't be drawn says so, and the menu still works to go elsewhere. */}
          <ErrorBoundary fallback={null}>
            <AutoBudgetNotice />
          </ErrorBoundary>
          <ErrorBoundary fallback={<Failed title="This page couldn’t be shown" />} resetKey={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </AntLayout.Content>
      </AntLayout>
      {narrow && (
        // From an account's transactions, it starts in that account.
        <PanelLink
          to={shownAccount ? `/add?account=${shownAccount}` : '/add'}
          className="fab"
          aria-label="Add a transaction"
          onClick={close}
        >
          <PlusOutlined aria-hidden />
        </PanelLink>
      )}
      {narrow && (
        <nav aria-label="Tabs" className="tab-bar" style={{ height: `calc(${TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom))` }}>
          {PAGES.filter((item) => TABS.includes(item.to)).map((item) => (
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
            aria-current={opened || (page !== undefined && !TABS.includes(page.to)) ? 'page' : undefined}
            onClick={() => setOpened(!opened)}
          >
            <EllipsisOutlined aria-hidden />
            <span>More</span>
          </button>
        </nav>
      )}
    </AntLayout>
  );
}
