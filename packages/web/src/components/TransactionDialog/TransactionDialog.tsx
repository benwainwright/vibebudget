import { EditDialog } from './EditDialog/EditDialog.tsx';
import { SplitDialog } from './SplitDialog/SplitDialog.tsx';
import type { Transaction, Account, CategoryGroup, Category, Split } from '@budget/core';
import { SlideIn } from '../SlideIn/SlideIn.tsx';

import { RuleForm } from '../RuleForm/RuleForm.tsx';
import { ruleFrom, scheduleFrom } from '../../lib/from-transaction.ts';
import { WhyCategory } from '../WhyCategory/WhyCategory.tsx';
import { RecurringForm } from '../RecurringForm/RecurringForm.tsx';

const TITLES = {
  split: 'Split across categories',
  rule: 'Create a rule',
  schedule: 'Schedule this',
  edit: 'Edit transaction',
  why: 'Why this category?',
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

export function TransactionDialog({ dialog, accounts, groups, categories, onSplit, onDialog, onClose }: TransactionDialogProperties) {
  return (
    <SlideIn open={dialog !== null} onClose={onClose} title={dialog ? TITLES[dialog.kind] : ''} width={560}>
      {dialog?.kind === 'split' && (
        <SplitDialog
          transaction={dialog.transaction}
          groups={groups}
          categories={categories}
          accounts={accounts}
          onSplit={onSplit}
          onClose={onClose}
        />
      )}
      {dialog?.kind === 'edit' && (
        <EditDialog
          transaction={dialog.transaction}
          accounts={accounts}
          groups={groups}
          categories={categories}
          onDialog={onDialog}
          onClose={onClose}
        />
      )}
      {dialog?.kind === 'rule' && <RuleForm rule={null} initial={ruleFrom(dialog.transaction)} onDone={onClose} />}
      {dialog?.kind === 'why' && <WhyCategory transaction={dialog.transaction} categories={categories} accounts={accounts} />}
      {dialog?.kind === 'schedule' && <RecurringForm series={null} initial={scheduleFrom(dialog.transaction)} onDone={onClose} />}
    </SlideIn>
  );
}
