import { buildOpensPopUp } from '#src/components/core/PopUp/opens-pop-up.ts';
import type { ComponentProps } from 'react';
import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { PopUp, type PopUpProperties } from '#src/components/core/PopUp/PopUp.tsx';
import { useButtonWithPopover } from './useButtonWithPopover.ts';

interface ButtonWithPopoverProperties extends ComponentProps<'button'> {
  readonly opens: Pick<PopUpProperties, 'label' | 'content'>;
}

export function ButtonWithPopover({ opens, ...button }: Readonly<ButtonWithPopoverProperties>) {
  const { isUsed, use, opener, isOpen, setIsOpen } = useButtonWithPopover();
  if (!isUsed) {
    return <PlainButton {...button} {...buildOpensPopUp(false)} onClick={use} />;
  }
  return (
    <PopUp {...opens} placement="bottomLeft" isOpen={isOpen} setIsOpen={setIsOpen} opener={opener}>
      <PlainButton {...button} {...buildOpensPopUp(isOpen)} ref={opener} />
    </PopUp>
  );
}
