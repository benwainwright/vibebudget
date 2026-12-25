import type { Transaction } from '@budget/core';
import { money } from '../../lib/format.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { PairPicker } from './PairPicker/PairPicker.tsx';

interface PairPanelProperties {
  readonly opened: Transaction | undefined;
  readonly onClose: () => void;
}

export function PairPanel({ opened, onClose }: PairPanelProperties) {
  const title = opened ? `Pair “${opened.payee}”, ${money(Math.abs(opened.amount))}` : '';
  return (
    <SlideIn open={opened !== undefined} onClose={onClose} title={title}>
      {opened && <PairPicker typed={opened} onDone={onClose} />}
    </SlideIn>
  );
}
