import { MoreOutlined } from '@ant-design/icons';
import { Button, Dropdown } from 'antd';
import type { AccountActionsProperties } from './AccountActions.tsx';
import { menuItems } from './menu-items.tsx';
import type { useAccountActions } from './useAccountActions.ts';

type AccountMenuProperties = Readonly<Pick<ReturnType<typeof useAccountActions>, 'choose'> & AccountActionsProperties>;

export function AccountMenu({ choose, account }: AccountMenuProperties) {
  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      menu={{
        items: menuItems(account),
        onClick: ({ key }) => {
          choose(key as Parameters<typeof choose>[0]);
        },
      }}
    >
      <Button type="text" icon={<MoreOutlined aria-hidden />} aria-label={`More for ${account.name}`} />
    </Dropdown>
  );
}
