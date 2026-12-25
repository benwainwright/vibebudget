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
import type { useAccountActions } from '../useAccountActions.ts';
import type { AccountActionsProperties } from '../AccountActions.tsx';

type AccountMenuProperties = Readonly<
  Pick<ReturnType<typeof useAccountActions>, 'setConfirming' | 'hide'> & Pick<AccountActionsProperties, 'account'>
>;

export function AccountMenu({ setConfirming, hide, account }: AccountMenuProperties) {
  return (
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
  );
}
