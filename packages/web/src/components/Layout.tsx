import { AppShell, Burger, Button, Divider, Group, NavLink as MantineNavLink, Stack, Text, Title } from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconBuildingBank, IconFilter, IconListDetails, IconLogout, IconMail, IconRepeat } from '@tabler/icons-react';
import { NavLink, Outlet } from 'react-router';
import { amountColor, money } from '../format.ts';
import { useAccounts } from '../queries.ts';

export function Layout({ onSignOut }: { onSignOut: () => void }) {
  const [opened, { toggle, close }] = useDisclosure();
  const accounts = useAccounts();

  const link = (to: string, label: string, icon: React.ReactNode) => (
    <MantineNavLink component={NavLink} to={to} end={to === '/'} label={label} leftSection={icon} onClick={close} />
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
          {link('/', 'Budget', <IconMail size={18} />)}
          {link('/accounts', 'Accounts', <IconBuildingBank size={18} />)}
          {link('/transactions', 'Transactions', <IconListDetails size={18} />)}
          {link('/rules', 'Rules', <IconFilter size={18} />)}
          {link('/recurring', 'Recurring', <IconRepeat size={18} />)}
        </nav>
        <Divider my="sm" label="Accounts" labelPosition="left" />
        <Stack gap={4}>
          {accounts.data
            ?.filter((account) => !account.closed)
            .map((account) => (
              <MantineNavLink
                key={account.id}
                component={NavLink}
                to={`/transactions?accountId=${account.id}`}
                label={account.name}
                onClick={close}
                rightSection={
                  <Text size="sm" c={amountColor(account.balance)}>
                    {money(account.balance, account.currency)}
                  </Text>
                }
              />
            ))}
        </Stack>
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
    </AppShell>
  );
}
