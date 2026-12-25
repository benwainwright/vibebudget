import { DeleteWarning } from './DeleteWarning/DeleteWarning.tsx';
import { type ReactNode, useState, cloneElement } from 'react';
import { Button, Popover } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { definedOnly } from '@budget/core';

export interface Properties {
  readonly label: string;
  readonly warning: ReactNode;
  readonly onConfirm: () => void;
  readonly disabled?: boolean;
  readonly children?: ReactNode;
}

export function DeleteButton({ label, warning, onConfirm, disabled, children }: Properties) {
  const [opened, setOpened] = useState(false);
  const [used, setUsed] = useState(false);
  const button = <Button type="text" icon={<DeleteOutlined aria-hidden />} aria-label={label} {...definedOnly({ disabled })} />;
  if (!used) {
    return cloneElement(button, {
      onClick: () => {
        setUsed(true);
        setOpened(true);
      },
    });
  }
  return (
    <Popover
      open={opened}
      onOpenChange={setOpened}
      trigger="click"
      destroyOnHidden
      placement="bottomRight"
      content={<DeleteWarning warning={warning} children={children} onConfirm={onConfirm} setOpened={setOpened} />}
    >
      {button}
    </Popover>
  );
}
