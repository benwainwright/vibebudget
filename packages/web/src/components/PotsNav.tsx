import { ActionIcon, Checkbox, Divider, Group, Menu, NavLink, Stack, Text } from '@mantine/core';
import { IconAdjustmentsHorizontal } from '@tabler/icons-react';
import { Link, useLocation } from 'react-router';
import { client, unwrap } from '../api.ts';
import { amountColor, money } from '../format.ts';
import { queries, useAccounts, useOptimistic, usePotList } from '../queries.ts';

/**
 * The bank's pots, under the accounts in the sidebar. Each can be hidden from
 * the menu beside the heading, and an account that's hidden or closed takes
 * its pots with it.
 */
export function PotsNav({ onNavigate }: { onNavigate?: () => void }) {
  const list = usePotList();
  const shownAccounts = new Set(
    useAccounts()
      .data?.filter((account) => !account.closed && !account.hidden)
      .map((account) => account.id),
  );
  const location = useLocation();
  const save = useOptimistic({
    mutationFn: (hiddenPotIds: string[]) => unwrap(client.pots.settings.$patch({ json: { hiddenPotIds } })),
    affects: [['pots']],
    // The menu only shows once the pots have loaded.
    update: (cache, hiddenPotIds) =>
      cache.setQueryData(queries.potList().queryKey, (data) => ({ ...(data as NonNullable<typeof data>), hiddenPotIds })),
  });

  const accounts = (list.data?.accounts ?? []).filter((account) => shownAccounts.has(account.accountId));
  if (accounts.length === 0) return null;
  const hidden = new Set(list.data?.hiddenPotIds);
  const allPots = accounts.flatMap((account) => account.pots);
  const toggle = (potId: string) => save.mutate(hidden.has(potId) ? [...hidden].filter((id) => id !== potId) : [...hidden, potId]);

  return (
    <>
      <Divider
        my="sm"
        labelPosition="left"
        label={
          <Group gap={4}>
            Pots
            <Menu position="bottom-start" closeOnItemClick={false} withinPortal>
              <Menu.Target>
                <ActionIcon variant="subtle" color="gray" size="xs" aria-label="Choose which pots show">
                  <IconAdjustmentsHorizontal size={12} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Label>Show in the sidebar</Menu.Label>
                {allPots.map((pot) => (
                  <Menu.Item key={pot.id} onClick={() => toggle(pot.id)}>
                    <Checkbox
                      label={pot.name}
                      checked={!hidden.has(pot.id)}
                      readOnly
                      tabIndex={-1}
                      styles={{ input: { cursor: 'pointer' } }}
                    />
                  </Menu.Item>
                ))}
              </Menu.Dropdown>
            </Menu>
          </Group>
        }
      />
      <Stack gap={4} data-testid="pots-nav">
        {accounts.map((account) => {
          const shown = account.pots.filter((pot) => !hidden.has(pot.id));
          return (
            <Stack key={account.accountId} gap={4}>
              {accounts.length > 1 && (
                <Text size="xs" c="dimmed" px="sm">
                  {account.accountName}
                </Text>
              )}
              {account.error && (
                <Text size="xs" c="dimmed" px="sm">
                  Couldn’t read the pots: {account.error}
                </Text>
              )}
              {shown.map((pot) => {
                const to = `/pots/${account.accountId}/${pot.id}`;
                return (
                  <NavLink
                    key={pot.id}
                    component={Link}
                    to={to}
                    active={location.pathname === to}
                    onClick={onNavigate}
                    label={pot.name}
                    rightSection={
                      <Text size="sm" c={amountColor(pot.balance)} style={{ whiteSpace: 'nowrap' }}>
                        {money(pot.balance)}
                      </Text>
                    }
                  />
                );
              })}
              {!account.error && shown.length === 0 && (
                <Text size="xs" c="dimmed" px="sm">
                  {account.pots.length === 0 ? 'No pots.' : 'All pots hidden.'}
                </Text>
              )}
            </Stack>
          );
        })}
      </Stack>
    </>
  );
}
