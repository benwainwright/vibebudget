import { buildOpensPopUp } from '#src/components/core/PopUp/opens-pop-up.ts';
import { type ReactNode, cloneElement } from 'react';
import { Button, type ButtonProps } from 'antd';
import { PopUp } from '#src/components/core/PopUp/PopUp.tsx';
import { DeleteOutlined } from '@ant-design/icons';
import { pickDefined, hasText } from '@budget/core';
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

const buildAppearance = (words: string | null): ButtonProps =>
  hasText(words) ? { danger: true, children: words } : { type: 'text', icon: <DeleteOutlined aria-hidden /> };

export function DeleteButton({ label, verb = 'Delete', disabled, hasLabel = false, isAsking = false, ...bubble }: Properties) {
  const { opener, isOpen, setIsOpen, isUsed, open, close } = useDeleteButton(isAsking);
  const button = (
    <Button
      {...buildAppearance(hasLabel ? verb : null)}
      aria-label={label}
      {...pickDefined({ disabled })}
      {...buildOpensPopUp(isOpen)}
      ref={opener}
    />
  );
  if (!isUsed) {
    return cloneElement(button, { onClick: open });
  }
  return (
    <PopUp
      label={label}
      isOpen={isOpen}
      setIsOpen={setIsOpen}
      opener={opener}
      placement={hasLabel ? 'topLeft' : 'bottomRight'}
      content={<ConfirmBubble {...bubble} confirmText={verb} onClose={close} />}
    >
      {button}
    </PopUp>
  );
}
