import type { Transaction } from '@budget/core';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import { PairPicker } from './PairPicker/PairPicker.tsx';

interface PairPanelProperties {
  readonly opened: Transaction | undefined;
  readonly onClose: () => void;
}

export function PairPanel({ opened, onClose }: PairPanelProperties) {
  return (
    <SlideIn
      isWide
      open={opened !== undefined}
      onClose={onClose}
      title={opened && `Pair ${opened.payee}`}
    >
      {opened && <PairPicker typed={opened} onDone={onClose} />}
    </SlideIn>
  );
}
