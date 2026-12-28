import { Button } from 'antd';
import { toDecimalString } from '@budget/core';
import { money } from '#src/lib/format.ts';
import type { useChangeForm } from './useChangeForm.ts';

type OnTopButtonProperties = Readonly<Pick<ReturnType<typeof useChangeForm>, 'onTop' | 'setAmountText'>>;

export function OnTopButton({ onTop, setAmountText }: OnTopButtonProperties) {
  return (
    onTop !== null && (
      <Button
        block
        style={{ height: 'auto', paddingBlock: 4, whiteSpace: 'normal' }}
        onClick={() => {
          setAmountText(toDecimalString(onTop));
        }}
      >
        On top of the usual: make it {money(onTop)}
      </Button>
    )
  );
}
