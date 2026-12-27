import type { Account, Category, CategoryGroup, Split, Transaction } from '@budget/core';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { DialogForm } from './DialogForm.tsx';

const TITLES = {
  split: (payee: string) => `Split ${payee}`,
  rule: () => 'Add rule',
  schedule: () => 'Add scheduled payment',
  edit: (payee: string) => `Edit ${payee}`,
  why: () => 'Why this category?',
  delete: (payee: string) => `Delete ${payee}?`,
} as const;

export type DialogChoice = { kind: keyof typeof TITLES; transaction: Transaction } | null;

export interface TransactionDialogProperties {
  readonly dialog: DialogChoice;
  readonly accounts: Account[] | undefined;
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
  readonly onSplit: (id: string, splits: Split[]) => void;
  readonly onDialog: (dialog: DialogChoice) => void;
  readonly onClose: () => void;
}

export function TransactionDialog({ dialog, ...properties }: TransactionDialogProperties) {
  return (
    <SlideIn
      open={dialog !== null}
      onClose={properties.onClose}
      title={dialog ? TITLES[dialog.kind](dialog.transaction.payee) : ''}
      width={560}
      short={dialog?.kind === 'delete'}
    >
      {dialog && <DialogForm {...properties} dialog={dialog} />}
    </SlideIn>
  );
}
