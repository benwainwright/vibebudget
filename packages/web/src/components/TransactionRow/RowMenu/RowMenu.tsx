import { type MenuProps, Button, Dropdown } from 'antd';
import { useState, cloneElement } from 'react';
import { MoreOutlined } from '@ant-design/icons';

export function RowMenu({ label, items }: { label: string; items: NonNullable<MenuProps['items']> }) {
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
