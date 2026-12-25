import { type MenuProps, Button, Dropdown } from 'antd';
import { useState, cloneElement } from 'react';
import { MoreOutlined } from '@ant-design/icons';

interface RowMenuProperties {
  readonly label: string;
  readonly items: NonNullable<MenuProps['items']>;
}

export function RowMenu({ label, items }: RowMenuProperties) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  const button = <Button type="text" icon={<MoreOutlined aria-hidden />} aria-label={label} />;
  if (!used) {
    return cloneElement(button, {
      onClick: () => {
        setUsed(true);
        setOpen(true);
      },
    });
  }
  return (
    <Dropdown
      trigger={['click']}
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
      menu={{
        items,
        onClick: () => {
          setOpen(false);
        },
      }}
    >
      {button}
    </Dropdown>
  );
}
