import { DeleteWarning } from './DeleteWarning.tsx';
import { type ReactNode, useState, cloneElement } from 'react';
import { Button, type ButtonProps, Popover } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { definedOnly } from '@budget/core';

export interface Properties {
  readonly label: string;
  readonly warning: ReactNode;
  readonly onConfirm: () => void;
  readonly disabled?: boolean;
  readonly hasLabel?: boolean;
  readonly children?: ReactNode;
}

const appearance = (hasLabel: boolean): ButtonProps =>
  hasLabel ? { danger: true, children: 'Delete' } : { type: 'text', icon: <DeleteOutlined aria-hidden /> };

export function DeleteButton({ label, warning, onConfirm, disabled, hasLabel = false, children }: Properties) {
  const [opened, setOpened] = useState(false);
  const [used, setUsed] = useState(false);
  const button = <Button {...appearance(hasLabel)} aria-label={label} {...definedOnly({ disabled })} />;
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
      placement={hasLabel ? 'topLeft' : 'bottomRight'}
      content={<DeleteWarning warning={warning} children={children} onConfirm={onConfirm} setOpened={setOpened} />}
    >
      {button}
    </Popover>
  );
}
