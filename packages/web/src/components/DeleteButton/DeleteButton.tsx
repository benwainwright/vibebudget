import { type ReactNode, cloneElement } from 'react';
import { Button, type ButtonProps, Popover } from 'antd';
import { DeleteOutlined } from '@ant-design/icons';
import { definedOnly, hasText } from '@budget/core';
import { ConfirmBubble } from './ConfirmBubble.tsx';
import { useDeleteButton } from './useDeleteButton.ts';

export interface Properties {
  readonly label: string;
  readonly warning: ReactNode;
  readonly onConfirm: () => void;
  readonly verb?: string;
  readonly disabled?: boolean;
  readonly hasLabel?: boolean;
  readonly isAsking?: boolean;
  readonly children?: ReactNode;
}

const appearance = (words: string | null): ButtonProps =>
  hasText(words) ? { danger: true, children: words } : { type: 'text', icon: <DeleteOutlined aria-hidden /> };

export function DeleteButton({ label, verb = 'Delete', disabled, hasLabel = false, isAsking = false, ...bubble }: Properties) {
  const { isOpen, setIsOpen, isUsed, open, close } = useDeleteButton(isAsking);
  const button = <Button {...appearance(hasLabel ? verb : null)} aria-label={label} {...definedOnly({ disabled })} />;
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
      content={<ConfirmBubble {...bubble} confirmText={verb} onClose={close} />}
    >
      {button}
    </Popover>
  );
}
