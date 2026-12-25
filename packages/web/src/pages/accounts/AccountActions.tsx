import { type Account } from '@budget/core';
import {
  DeleteOutlined,
  DisconnectOutlined,
  EditOutlined,
  EyeInvisibleOutlined,
  EyeOutlined,
  FileSearchOutlined,
  MoreOutlined,
} from '@ant-design/icons';
import { Button, Dropdown, Flex, Tag, Typography } from 'antd';
import { useState } from 'react';
import { client, unwrap } from '../../api.ts';
import { money } from '../../format.ts';
import { updateList } from '../../cache.ts';
import { useCheckWebhooks, useOptimistic, useWebhooks } from '../../queries.ts';
import { Muted } from '../../ui.tsx';
import { ConfirmPanel, SlideIn } from '../../components/SlideIn.tsx';
import { EditAccountForm } from './AccountForms.tsx';
import { StatementForm } from './StatementForm.tsx';

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

/** When the bank's last balance and the app's differ: says by how much, and offers to match the bank. */
export function BalanceCheck({ account }: { account: Account }) {
  const reconcile = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].reconcile.$post({ param: { id } })),
    affects: [['accounts'], ['budget'], ['transactions']],
    // Only offered while the bank has given a balance.
    update: (queryClient, id) => {
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((item) => (item.id === id ? { ...item, balance: account.bankBalance as number } : item)),
      );
    },
  });
  if (account.bankBalance === null || account.bankBalance === account.balance) return null;
  return (
    <Flex vertical gap={2} align="flex-end" data-testid="balance-check">
      <Typography.Text type="warning" style={{ fontSize: 12 }} title="Transactions may be missing, deleted, or not yet sent by the bank">
        Bank says {money(account.bankBalance, account.currency)}
      </Typography.Text>
      <Button
        size="small"
        type="link"
        title="Adds a balance adjustment today, which goes to or comes out of Ready to Assign"
        onClick={() => {
          reconcile.mutate(account.id);
        }}
      >
        Match bank
      </Button>
    </Flex>
  );
}

/** Editing, hiding, unlinking or deleting an account; the last two are confirmed first. */
export function AccountActions({ account }: { account: Account }) {
  const [confirming, setConfirming] = useState<'unlink' | 'delete' | 'edit' | 'statement' | null>(null);
  const hide = useOptimistic({
    mutationFn: (hidden: boolean) => unwrap(client.accounts[':id'].$patch({ param: { id: account.id }, json: { hidden } })),
    affects: [['accounts']],
    update: (queryClient, hidden) => {
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((item) => (item.id === account.id ? { ...item, hidden } : item)),
      );
    },
  });
  const unlink = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].unlink.$post({ param: { id } })),
    affects: [['accounts'], ['pots']],
    update: (queryClient, id) => {
      updateList<Account>(queryClient, ['accounts'], (accounts) =>
        accounts.map((item) => (item.id === id ? { ...item, bank: null } : item)),
      );
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].$delete({ param: { id } })),
    affects: [['accounts'], ['budget'], ['transactions'], ['pots']],
    update: (queryClient, id) => {
      updateList<Account>(queryClient, ['accounts'], (accounts) => accounts.filter((item) => item.id !== id));
    },
  });

  return (
    <>
      <Dropdown
        trigger={['click']}
        placement="bottomRight"
        menu={{
          items: [
            {
              key: 'edit',
              icon: <EditOutlined aria-hidden />,
              label: 'Edit account',
              onClick: () => {
                setConfirming('edit');
              },
            },
            ...(account.bank
              ? [
                  {
                    key: 'statement',
                    icon: <FileSearchOutlined aria-hidden />,
                    label: 'Fill gaps from a Monzo export',
                    onClick: () => {
                      setConfirming('statement');
                    },
                  },
                ]
              : []),
            {
              key: 'hide',
              icon: account.hidden ? <EyeOutlined aria-hidden /> : <EyeInvisibleOutlined aria-hidden />,
              label: account.hidden ? 'Show in sidebar' : 'Hide from sidebar',
              onClick: () => {
                hide.mutate(!account.hidden);
              },
            },
            ...(account.bank
              ? [
                  {
                    key: 'unlink',
                    icon: <DisconnectOutlined aria-hidden />,
                    label: 'Unlink from Monzo',
                    onClick: () => {
                      setConfirming('unlink');
                    },
                  },
                ]
              : []),
            {
              key: 'delete',
              icon: <DeleteOutlined aria-hidden />,
              danger: true,
              label: 'Delete account',
              onClick: () => {
                setConfirming('delete');
              },
            },
          ],
        }}
      >
        <Button type="text" icon={<MoreOutlined aria-hidden />} aria-label={`More for ${account.name}`} />
      </Dropdown>
      <SlideIn
        open={confirming === 'statement'}
        onClose={() => {
          setConfirming(null);
        }}
        title={`Fill gaps in ${account.name}`}
      >
        <StatementForm
          account={account}
          onDone={() => {
            setConfirming(null);
          }}
        />
      </SlideIn>
      <SlideIn
        open={confirming === 'edit'}
        onClose={() => {
          setConfirming(null);
        }}
        title={`Edit ${account.name}`}
      >
        <EditAccountForm
          account={account}
          onDone={() => {
            setConfirming(null);
          }}
        />
      </SlideIn>
      <ConfirmPanel
        open={confirming === 'unlink' || confirming === 'delete'}
        title={confirming === 'unlink' ? `Unlink ${account.name}?` : `Delete ${account.name}?`}
        confirmText={confirming === 'unlink' ? 'Unlink' : 'Delete'}
        cancelText="Cancel"
        danger={confirming === 'delete'}
        onConfirm={() => {
          (confirming === 'unlink' ? unlink : remove).mutate(account.id);
        }}
        onClose={() => {
          setConfirming(null);
        }}
      >
        {confirming === 'unlink'
          ? 'It stops syncing and the app forgets its access to Monzo. The account and its transactions stay, as a manual account. Linking Monzo again picks it back up.'
          : 'The account and all its transactions are deleted, which changes your budget. This can’t be undone.'}
      </ConfirmPanel>
    </>
  );
}

/** Whether an account syncs from Monzo, and when it last did, or that it's kept by hand. */
export function BankStatus({ account }: { account: Account }) {
  return account.bank ? (
    <Flex vertical align="flex-start">
      <Typography.Text>Monzo</Typography.Text>
      <Muted small>
        {account.bank.lastSyncedAt ? `Synced ${new Date(account.bank.lastSyncedAt).toLocaleString('en-GB')}` : 'Not synced yet'}
      </Muted>
      <WebhookStatusLine accountId={account.id} />
      {account.bank.status === 'expired' ? (
        <Tag color="orange">Reconnect needed</Tag>
      ) : (
        account.bank.accessExpiresAt && <Muted small>Reconnect by {formatDate(account.bank.accessExpiresAt)}</Muted>
      )}
    </Flex>
  ) : account.lastSyncedAt ? (
    <span title="Link Monzo again to carry on syncing from here">
      <Muted small>Not linked · synced to {formatDate(account.lastSyncedAt)}</Muted>
    </span>
  ) : (
    <Muted>Manual</Muted>
  );
}

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/** Whether the bank can tell the app about payments as they happen, and what it sent last. */
function WebhookStatusLine({ accountId }: { accountId: string }) {
  const statuses = useWebhooks();
  const check = useCheckWebhooks();
  const status = statuses.data?.find((candidate) => candidate.accountId === accountId);
  if (!status) return null;
  const last = status.lastMessage;
  return (
    <Flex vertical align="flex-start" data-testid={`webhook-${accountId}`}>
      {status.error ? (
        <Tag color="red" title={status.error}>
          Live updates failing: {status.error}
        </Tag>
      ) : status.address ? (
        <Muted small>
          Live updates to {new URL(status.address).host}, checked {formatTime(status.checkedAt as string)}
        </Muted>
      ) : (
        <Tag color="orange">Live updates not set up</Tag>
      )}
      <Muted small>
        {last
          ? `Last from the bank ${formatTime(last.at)}: ${last.outcome}${last.amount === null ? '' : `, ${money(last.amount)}`}`
          : 'Nothing from the bank yet'}
      </Muted>
      <Button
        size="small"
        type="link"
        style={{ padding: 0 }}
        loading={check.isPending}
        onClick={() => {
          check.mutate();
        }}
      >
        Check live updates
      </Button>
    </Flex>
  );
}
