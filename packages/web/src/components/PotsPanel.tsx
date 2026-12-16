import type { PotSettings } from '@budget/core';
import { Alert, Badge, Button, Card, Group, NumberInput, Select, Stack, Switch, Table, Text, Title } from '@mantine/core';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { client, unwrap } from '../api.ts';
import { money } from '../format.ts';
import { queries, syncPots, useOptimistic, usePots } from '../queries.ts';

export type PotStatus = NonNullable<ReturnType<typeof usePots>['data']>;

/** Why pots can't be picked right now, if they can't. */
export function potProblem(status: PotStatus): string | null {
  if (status.error) return 'Couldn’t load pots';
  return status.pots.length === 0 ? 'No pots found' : null;
}

/** A pot picker for a category or group. Empty means no pot. */
export function PotSelect({
  label,
  value,
  placeholder,
  pots,
  problem = null,
  onChange,
}: {
  label: string;
  value: string | null;
  placeholder: string;
  pots: PotStatus['pots'];
  problem?: string | null;
  onChange: (potId: string | null) => void;
}) {
  return (
    <Select
      aria-label={label}
      size="xs"
      placeholder={problem ?? placeholder}
      disabled={problem !== null}
      error={problem === 'Couldn’t load pots'}
      data={pots.map((pot) => ({ value: pot.id, label: pot.name }))}
      value={value}
      onChange={onChange}
      clearable
    />
  );
}

/**
 * Settings for keeping Monzo pots in step with the budget, and a preview of
 * the transfers that would make them match.
 */
export function PotsPanel() {
  const status = usePots();
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState(false);
  const save = useOptimistic({
    mutationFn: (changes: Partial<PotSettings>) => unwrap(client.pots.settings.$patch({ json: changes })),
    // The budget is listed so the pots are brought into line once the settings change.
    affects: [['pots'], ['budget']],
    update: (cache, changes) =>
      cache.setQueryData(queries.pots().queryKey, (data) => {
        const current = data as PotStatus;
        return { ...current, settings: { ...current.settings, ...changes } };
      }),
  });

  const data = status.data;
  if (!data) return status.error ? <Alert color="red">{status.error.message}</Alert> : null;
  const { settings, plan } = data;
  const potName = (id: string) => data.pots.find((pot) => pot.id === id)?.name ?? 'a deleted pot';

  return (
    <Card withBorder data-testid="pots">
      <Stack gap="sm">
        <Group justify="space-between">
          <Title order={4}>Monzo pots</Title>
          {settings.accountId && (
            <Badge color={settings.enabled ? 'teal' : 'gray'}>{settings.enabled ? 'Moving money' : 'Preview only'}</Badge>
          )}
        </Group>
        {settings.accountId === null ? (
          <Text size="sm" c="dimmed">
            Link a Monzo account to keep its pots in step with your budget.
          </Text>
        ) : (
          <>
            <Text size="sm" c="dimmed">
              Choose a pot for a group or category below, and the money available in it is kept in that pot. Money you assign to later
              months is kept in the later pot until it’s needed.
            </Text>
            {data.error && (
              <Alert color="red" title="Couldn’t read your pots from Monzo">
                {data.error}
              </Alert>
            )}
            {!data.error && data.pots.length === 0 && (
              <Alert color="yellow">
                Monzo didn’t return any pots for{' '}
                {data.accounts.find((account) => account.id === settings.accountId)?.name ?? 'this account'}.
              </Alert>
            )}
            <Group align="end">
              {data.accounts.length > 1 && (
                <Select
                  label="Account"
                  size="xs"
                  data={data.accounts.map((account) => ({ value: account.id, label: account.name }))}
                  value={settings.accountId}
                  onChange={(accountId) => save.mutate({ accountId })}
                  allowDeselect={false}
                />
              )}
              <PotSelect
                label="Pot for later months"
                placeholder="No later pot"
                value={settings.laterPotId}
                pots={data.pots}
                onChange={(laterPotId) => save.mutate({ laterPotId })}
              />
              <NumberInput
                label="Move next month’s money this many days early"
                size="xs"
                w={300}
                min={0}
                max={27}
                allowDecimal={false}
                value={settings.rolloverDays}
                onChange={(days) => typeof days === 'number' && save.mutate({ rolloverDays: days })}
              />
            </Group>
            <NumberInput
              label="Always keep this much outside the pots"
              description="For card payments and direct debits. Pots are only topped up while the account keeps this much."
              size="xs"
              w={300}
              min={0}
              decimalScale={2}
              prefix="£"
              value={settings.keepInAccount / 100}
              onChange={(pounds) => typeof pounds === 'number' && save.mutate({ keepInAccount: Math.round(pounds * 100) })}
            />
            <Switch
              label="Move money between pots"
              description="Off, the app only shows the transfers it would make. On, it makes them after the budget changes, showing them first so you can stop them."
              checked={settings.enabled}
              onChange={(event) => save.mutate({ enabled: event.currentTarget.checked })}
            />
            <Switch
              label="Auto budget when income arrives"
              checked={settings.autoBudgetOnIncome}
              onChange={(event) => save.mutate({ autoBudgetOnIncome: event.currentTarget.checked })}
            />
            {plan && plan.missing.length > 0 && (
              <Alert color="yellow">
                {plan.missing.length === 1 ? 'A pot that is' : `${plan.missing.length} pots that are`} chosen here no longer exist in Monzo.
                Choose another.
              </Alert>
            )}
            {plan && (
              <Stack gap={4} data-testid="pot-plan">
                <Text fw={500} size="sm">
                  {plan.transfers.length === 0
                    ? 'Your pots match your budget.'
                    : settings.enabled
                      ? 'Transfers waiting to be made'
                      : 'Transfers the app would make'}
                </Text>
                {plan.heldBack > 0 && (
                  <Text size="sm" c="orange">
                    {money(plan.heldBack)} stays out of the pots, to keep {money(settings.keepInAccount)} in the account.
                  </Text>
                )}
                {plan.transfers.map((transfer) => (
                  <Text key={transfer.potId} size="sm">
                    {transfer.amount > 0
                      ? `${money(transfer.amount)} into ${transfer.name}`
                      : `${money(-transfer.amount)} out of ${transfer.name}`}
                  </Text>
                ))}
              </Stack>
            )}
            {settings.enabled && (
              <Group>
                <Button
                  size="xs"
                  variant="light"
                  loading={syncing}
                  onClick={async () => {
                    setSyncing(true);
                    await syncPots(queryClient);
                    setSyncing(false);
                  }}
                >
                  Sync pots now
                </Button>
              </Group>
            )}
            {data.recent.length > 0 && (
              <Table verticalSpacing={2} data-testid="pot-history">
                <Table.Tbody>
                  {data.recent.slice(0, 5).map((transfer) => (
                    <Table.Tr key={transfer.id}>
                      <Table.Td>{new Date(transfer.createdAt).toLocaleString('en-GB')}</Table.Td>
                      <Table.Td>
                        {transfer.amount > 0 ? `${money(transfer.amount)} into ` : `${money(-transfer.amount)} out of `}
                        {potName(transfer.potId)}
                      </Table.Td>
                      <Table.Td>
                        {transfer.status === 'done' ? (
                          <Badge color="teal">Done</Badge>
                        ) : (
                          <Badge color="red" title={transfer.error ?? ''}>
                            Failed
                          </Badge>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            )}
          </>
        )}
      </Stack>
    </Card>
  );
}
