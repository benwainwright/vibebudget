import type { Account } from '@budget/core';
import { useState } from 'react';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { Dropdown, Button } from 'antd';
import {
  EditOutlined,
  FileSearchOutlined,
  EyeOutlined,
  EyeInvisibleOutlined,
  DisconnectOutlined,
  DeleteOutlined,
  MoreOutlined,
} from '@ant-design/icons';
import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { StatementForm } from '../StatementForm/StatementForm.tsx';
import { EditAccountForm } from '../EditAccountForm/EditAccountForm.tsx';
import { ConfirmPanel } from '../../../components/ConfirmPanel/ConfirmPanel.tsx';

export function AccountActions({ account }: { account: Account }) {
  const [confirming, setConfirming] = useState<'unlink' | 'delete' | 'edit' | 'statement' | null>(null);
  const hide = useOptimistic({
    mutationFn: (isHidden: boolean) => unwrap(client.accounts[':id'].$patch({ param: { id: account.id }, json: { hidden: isHidden } })),
    affects: [['accounts']],
    update: (queryClient, hidden) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) => accounts.map((item) => (item.id === account.id ? { ...item, hidden } : item)),
      });
    },
  });
  const unlink = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].unlink.$post({ param: { id } })),
    affects: [['accounts'], ['pots']],
    update: (queryClient, id) => {
      updateList<Account>({
        queryClient,
        queryKey: ['accounts'],
        change: (accounts) => accounts.map((item) => (item.id === id ? { ...item, bank: null } : item)),
      });
    },
  });
  const remove = useOptimistic({
    mutationFn: (id: string) => unwrap(client.accounts[':id'].$delete({ param: { id } })),
    affects: [['accounts'], ['budget'], ['transactions'], ['pots']],
    update: (queryClient, id) => {
      updateList<Account>({ queryClient, queryKey: ['accounts'], change: (accounts) => accounts.filter((item) => item.id !== id) });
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
