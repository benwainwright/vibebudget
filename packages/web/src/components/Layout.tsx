import { AppShell, Burger, Button, Divider, Group, NavLink as MantineNavLink, ScrollArea, Stack, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconArrowsExchange,
  IconBuildingBank,
  IconCategory,
  IconChartBar,
  IconFilter,
  IconHome,
  IconListDetails,
  IconLogout,
  IconMail,
  IconRepeat,
  IconUsers,
} from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { amountColor, money } from '../format.ts';
import { prefetchEverything, queries, ROUTE_DATA, useAccounts } from '../queries.ts';
import { PotsNav } from './PotsNav.tsx';

export function Layout({ onSignOut }: { onSignOut: () => void }) {
  const [opened, { toggle, close }] = useDisclosure();
  const accounts = useAccounts();
  const queryClient = useQueryClient();
  const location = useLocation();
  // Only the account whose transactions are showing is highlighted.
  const shownAccount = location.pathname === '/transactions' ? new URLSearchParams(location.search).get('accountId') : null;

  // Load every page's data up front, so moving around the app never waits on the network.
  useEffect(() => {
    void prefetchEverything(queryClient);
  }, [queryClient]);

  // Pointing at a link refreshes that page's data if it has gone stale.
  const warm = (to: string) => () => void Promise.all((ROUTE_DATA[to] as (client: typeof queryClient) => Promise<unknown>[])(queryClient));

  const link = (to: string, label: string, icon: React.ReactNode) => (
    <MantineNavLink
      component={NavLink}
      to={to}
      end={to === '/'}
      label={label}
      leftSection={icon}
      onClick={close}
      onMouseEnter={warm(to)}
      onFocus={warm(to)}
    />
  );

  return (
    <AppShell header={{ height: 56 }} navbar={{ width: 260, breakpoint: 'sm', collapsed: { mobile: !opened } }} padding="lg">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between">
          <Group gap="xs">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Toggle navigation" />
            <Title order={3}>Budget</Title>
          </Group>
          <Button variant="subtle" color="gray" leftSection={<IconLogout size={16} />} onClick={onSignOut}>
            Sign out
          </Button>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar p="sm">
        <nav aria-label="Main">
          {link('/', 'Home', <IconHome size={18} />)}
          {link('/budget', 'Budget', <IconMail size={18} />)}
          {link('/accounts', 'Accounts', <IconBuildingBank size={18} />)}
          {link('/transactions', 'Transactions', <IconListDetails size={18} />)}
          {link('/rules', 'Rules', <IconFilter size={18} />)}
          {link('/payees', 'Payees', <IconUsers size={18} />)}
          {link('/scheduled', 'Scheduled', <IconRepeat size={18} />)}
          {link('/categories', 'Categories', <IconCategory size={18} />)}
          {link('/reports', 'Reports', <IconChartBar size={18} />)}
          {link('/data', 'Import and export', <IconArrowsExchange size={18} />)}
        </nav>
        <AppShell.Section grow component={ScrollArea} mx="-sm" px="sm">
          <Divider my="sm" label="Accounts" labelPosition="left" />
          <Stack gap={4}>
            {accounts.data
              ?.filter((account) => !account.closed && !account.hidden)
              .map((account) => (
                <MantineNavLink
                  key={account.id}
                  component={Link}
                  active={account.id === shownAccount}
                  to={`/transactions?accountId=${account.id}`}
                  label={account.name}
                  onClick={close}
                  onMouseEnter={() => void queryClient.prefetchInfiniteQuery(queries.transactions({ accountId: account.id }))}
                  rightSection={
                    <Text size="sm" c={amountColor(account.balance)}>
                      {money(account.balance, account.currency)}
                    </Text>
                  }
                />
              ))}
          </Stack>
          <PotsNav onNavigate={close} />
        </AppShell.Section>
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
