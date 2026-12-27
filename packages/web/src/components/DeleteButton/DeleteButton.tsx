import { type ReactNode, cloneElement } from 'react';
import { Button, type ButtonProps, Popover } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { definedOnly } from '@budget/core';
import { ConfirmBubble } from './ConfirmBubble.tsx';
import { useDeleteButton } from './useDeleteButton.ts';

export interface Properties {
  readonly label: string;
  readonly warning: ReactNode;
  readonly onConfirm: () => void;
  readonly disabled?: boolean;
  readonly hasLabel?: boolean;
  readonly isAsking?: boolean;
  readonly children?: ReactNode;
}

const appearance = (hasLabel: boolean): ButtonProps =>
  hasLabel ? { danger: true, children: 'Delete' } : { type: 'text', icon: <DeleteOutlined aria-hidden /> };

export function DeleteButton({ label, disabled, hasLabel = false, isAsking = false, ...bubble }: Properties) {
  const { isOpen, setIsOpen, isUsed, open, close } = useDeleteButton(isAsking);
  const button = <Button {...appearance(hasLabel)} aria-label={label} {...definedOnly({ disabled })} />;
  if (!isUsed) {
    return cloneElement(button, { onClick: open });
  }
  return (
    <Popover
      open={isOpen}
      onOpenChange={setIsOpen}
      trigger="click"
      destroyOnHidden
      placement={hasLabel ? 'topLeft' : 'bottomRight'}
      content={<ConfirmBubble {...bubble} onClose={close} />}
    >
      {button}
    </Popover>
  );
}
