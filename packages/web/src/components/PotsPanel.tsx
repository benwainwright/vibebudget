import type { PotSettings } from '@budget/core';
import { Alert, Button, Card, Flex, Select, Tag, Typography } from 'antd';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { client, unwrap } from '../api.ts';
import { money } from '../format.ts';
import { queries, syncPots, useAccounts, useOptimistic, usePots } from '../queries.ts';
import { Muted, NumberField, SelectField, SwitchField } from '../ui.tsx';

export type PotStatus = NonNullable<ReturnType<typeof usePots>['data']>;

/** Why pots can't be picked right now, if they can't. */
export function potProblem(status: PotStatus): string | null {
  if (status.error) return 'Couldn’t load pots';
  return status.pots.length === 0 ? 'No pots found' : null;
}

/** A pot picker for a category or group. Empty means no pot. */
export function PotSelect({
  id,
  label,
  value,
  placeholder,
  pots,
  problem = null,
  size = 'small',
  onChange,
}: {
  id?: string;
  label: string;
  value: string | null;
  placeholder: string;
  pots: PotStatus['pots'];
  problem?: string | null;
  size?: 'small' | 'middle';
  onChange: (potId: string | null) => void;
}) {
  // A pot whose money counts as spent can't hold what's budgeted.
  const spent = new Set(
    useAccounts()
      .data?.filter((account) => account.pot?.spentOn)
      .map((account) => account.pot?.potId),
  );
  return (
    <Select
      id={id}
      aria-label={label}
      size={size}
      placeholder={problem ?? placeholder}
      disabled={problem !== null}
      status={problem === 'Couldn’t load pots' ? 'error' : undefined}
      options={pots.filter((pot) => !spent.has(pot.id)).map((pot) => ({ value: pot.id, label: pot.name }))}
      // A pot that's gone, or couldn't be read, shows as no pot rather than its id.
      value={pots.some((pot) => pot.id === value) ? value : undefined}
      onChange={(potId: string | undefined) => {
        onChange(potId ?? null);
      }}
      allowClear
      style={{ minWidth: 160 }}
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
    // An amount saves as it's typed, so £5 mustn't arrive after £500.
    scope: 'pot-settings',
    // The budget is listed so the pots are brought into line once the settings change.
    affects: [['pots'], ['budget']],
    update: (cache, changes) =>
      cache.setQueryData(queries.pots().queryKey, (data) => {
        const current = data as PotStatus;
        return { ...current, settings: { ...current.settings, ...changes } };
      }),
  });

  const data = status.data;
  if (!data) return status.error ? <Alert type="error" title={status.error.message} /> : null;
  const { settings, plan } = data;
  const potName = (id: string) => data.pots.find((pot) => pot.id === id)?.name ?? 'a deleted pot';

  return (
    <Card data-testid="pots">
      <Flex vertical gap={12}>
        {settings.accountId && (
          <div>
            <Tag color={settings.enabled ? 'green' : 'default'}>{settings.enabled ? 'Moving money' : 'Preview only'}</Tag>
          </div>
        )}
        {settings.accountId === null ? (
          <Muted>Link a Monzo account to keep its pots in step with your budget.</Muted>
        ) : (
          <>
            <Muted>
              Choose a pot for a group or category on <Link to="/budget">the budget</Link>, and the money available in it is kept in that
              pot. Money you assign to later months is kept in the later pot until the month begins, at midnight on the 1st, or as many days
              earlier as you choose.
            </Muted>
            {data.error && <Alert type="error" title="Couldn’t read your pots from Monzo" description={data.error} />}
            {!data.error && data.pots.length === 0 && (
              <Alert
                type="warning"
                title={`Monzo didn’t return any pots for ${data.accounts.find((account) => account.id === settings.accountId)?.name ?? 'this account'}.`}
              />
            )}
            <Flex align="flex-end" gap={12} wrap>
              {data.accounts.length > 1 && (
                <SelectField
                  label="Account"
                  width={200}
                  options={data.accounts.map((account) => ({ value: account.id, label: account.name }))}
                  value={settings.accountId}
                  onChange={(accountId) => {
                    save.mutate({ accountId });
                  }}
                />
              )}
              <PotSelect
                label="Pot for later months"
                placeholder="No later pot"
                value={settings.laterPotId}
                pots={data.pots}
                onChange={(laterPotId) => {
                  save.mutate({ laterPotId });
                }}
              />
              <NumberField
                label="Move next month’s money this many days early"
                width={300}
                min={0}
                max={27}
                precision={0}
                value={settings.rolloverDays}
                onChange={(days) => {
                  save.mutate({ rolloverDays: days });
                }}
              />
            </Flex>
            <NumberField
              label="Always keep this much outside the pots"
              description="For card payments and direct debits. Pots are only topped up while the account keeps this much."
              width={300}
              min={0}
              precision={2}
              prefix="£"
              value={settings.keepInAccount / 100}
              onChange={(pounds) => {
                save.mutate({ keepInAccount: Math.round(pounds * 100) });
              }}
            />
            <SwitchField
              label="Move money between pots"
              description="Off, the app only shows the transfers it would make. On, it makes them after the budget changes, showing them first so you can stop them. When you pay from the wrong place, it pays the money back from the category’s pot straight away."
              checked={settings.enabled}
              onChange={(enabled) => {
                save.mutate({ enabled });
              }}
            />
            <SwitchField
              label="Auto budget by itself"
              description="When income arrives, or a synced transaction leaves a category overfunded. Changes you make don’t set it off."
              checked={settings.autoBudgetOnIncome}
              onChange={(autoBudgetOnIncome) => {
                save.mutate({ autoBudgetOnIncome });
              }}
            />
            {plan && plan.missing.length > 0 && (
              <Alert
                type="warning"
                title={`${plan.missing.length === 1 ? 'A pot that is' : `${String(plan.missing.length)} pots that are`} chosen here no longer exist in Monzo. Choose another.`}
              />
            )}
            {plan && (
              <Flex vertical gap={4} data-testid="pot-plan">
                <Typography.Text strong>
                  {plan.transfers.length === 0
                    ? 'Your pots match your budget.'
                    : settings.enabled
                      ? 'Transfers waiting to be made'
                      : 'Transfers the app would make'}
                </Typography.Text>
                {plan.heldBack > 0 && (
                  <Typography.Text type="warning">
                    {money(plan.heldBack)} stays out of the pots, to keep {money(settings.keepInAccount)} in the account.
                  </Typography.Text>
                )}
                {plan.pots
                  .filter((pot) => pot.keptByMinimum > 0)
                  .map((pot) => (
                    <Typography.Text key={pot.potId} type="warning">
                      {money(pot.keptByMinimum)} stays in {pot.name}, to keep its {money(pot.minimum)} minimum.
                    </Typography.Text>
                  ))}
                {plan.transfers.map((transfer) => (
                  <Typography.Text key={transfer.potId}>
                    {transfer.amount > 0
                      ? `${money(transfer.amount)} into ${transfer.name}`
                      : `${money(-transfer.amount)} out of ${transfer.name}`}
                  </Typography.Text>
                ))}
              </Flex>
            )}
            {plan && plan.pots.length > 0 && (
              <Flex vertical gap={4} data-testid="pot-minimums">
                <Typography.Text strong>Minimum balances</Typography.Text>
                <Muted>
                  Some pots, like savings pots, won’t let you take out everything. Syncs leave at least this much in each. When Monzo
                  refuses a withdrawal, the app sets it for you.
                </Muted>
                <Flex gap={12} wrap>
                  {plan.pots.map((pot) => (
                    <NumberField
                      key={pot.potId}
                      label={`Minimum in ${pot.name}`}
                      width={180}
                      min={0}
                      precision={2}
                      prefix="£"
                      value={pot.minimum / 100}
                      onChange={(pounds) => {
                        save.mutate({ potMinimums: { ...settings.potMinimums, [pot.potId]: Math.round(pounds * 100) } });
                      }}
                    />
                  ))}
                </Flex>
              </Flex>
            )}
            {settings.enabled && (
              <div>
                <Button
                  size="small"
                  loading={syncing}
                  onClick={async () => {
                    setSyncing(true);
                    await syncPots(queryClient);
                    setSyncing(false);
                  }}
                >
                  Sync pots now
                </Button>
              </div>
            )}
            {data.recent.length > 0 && (
              <table data-testid="pot-history" style={{ borderCollapse: 'collapse' }}>
                <tbody>
                  {data.recent.slice(0, 5).map((transfer) => (
                    <tr key={transfer.id}>
                      <td style={{ padding: '2px 12px 2px 0' }}>{new Date(transfer.createdAt).toLocaleString('en-GB')}</td>
                      <td style={{ padding: '2px 12px' }}>
                        {transfer.amount > 0 ? `${money(transfer.amount)} into ` : `${money(-transfer.amount)} out of `}
                        {potName(transfer.potId)}
                      </td>
                      <td style={{ padding: '2px 0' }}>
                        {transfer.status === 'done' ? (
                          <Tag color="green">Done</Tag>
                        ) : (
                          <Tag color="red" title={transfer.error ?? ''}>
                            Failed
                          </Tag>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        )}
      </Flex>
    </Card>
  );
}
