import { Flex, Popover, type PopoverProps } from 'antd';
import type { ReactElement, ReactNode, RefObject } from 'react';
import styles from './PopUp.module.css';
import { usePopUp } from './usePopUp.ts';

export interface PopUpProperties {
  readonly label: string;
  readonly content: ReactNode;
  readonly placement: NonNullable<PopoverProps['placement']>;
  readonly isOpen: boolean;
  readonly setIsOpen: (isOpen: boolean) => void;
  readonly opener: RefObject<HTMLElement | null>;
  readonly children: ReactElement;
}

export const opensPopUp = (isOpen: boolean) =>
  ({ 'aria-haspopup': 'dialog', 'aria-expanded': isOpen }) as const;

export function PopUp({
  label,
  content,
  placement,
  isOpen,
  setIsOpen,
  opener,
  children,
}: PopUpProperties) {
  const { enter, panel, leaveAtEdge } = usePopUp({
    isOpen,
    opener,
    close: () => {
      setIsOpen(false);
    },
  });
  return (
    <Popover
      open={isOpen}
      onOpenChange={setIsOpen}
      afterOpenChange={enter}
      trigger="click"
      destroyOnHidden
      placement={placement}
      content={
        <Flex
          vertical
          ref={panel}
          role="dialog"
          aria-label={label}
          tabIndex={-1}
          className={styles['panel']}
          onKeyDown={leaveAtEdge}
        >
          {content}
        </Flex>
      }
    >
      {children}
    </Popover>
  );
}
