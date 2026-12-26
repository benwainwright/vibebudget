import { Popover, type PopoverProps } from 'antd';
import type { ComponentProps } from 'react';
import { PlainButton } from '#src/components/PlainButton.tsx';
import { useButtonWithPopover } from './useButtonWithPopover.ts';

interface ButtonWithPopoverProperties extends ComponentProps<'button'> {
  readonly opens: Pick<PopoverProps, 'content' | 'placement' | 'destroyOnHidden'>;
}

export function ButtonWithPopover({ opens, ...button }: Readonly<ButtonWithPopoverProperties>) {
  const { isUsed, use, focusOn } = useButtonWithPopover();
  if (!isUsed) {
    return <PlainButton {...button} onClick={use} />;
  }
  return (
    <Popover trigger="click" defaultOpen {...opens}>
      <PlainButton {...button} ref={focusOn} />
    </Popover>
  );
}
