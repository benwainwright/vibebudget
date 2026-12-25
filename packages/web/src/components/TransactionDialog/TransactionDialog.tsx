import type { Transaction, Account, CategoryGroup, Category, Split } from '@budget/core';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { SplitEditor } from '../SplitEditor/SplitEditor.tsx';
import { transferTargets } from '../TransactionRow/transfer-targets.ts';
import { EditTransactionForm } from '../EditTransactionForm/EditTransactionForm.tsx';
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

export function TransactionDialog({
  dialog,
  accounts,
  groups,
  categories,
  onSplit,
  onDialog,
  onClose,
}: {
  dialog: DialogChoice;
  accounts: Account[] | undefined;
  groups: CategoryGroup[];
  categories: Category[];
  onSplit: (id: string, splits: Split[]) => void;
  onDialog: (dialog: DialogChoice) => void;
  onClose: () => void;
}) {
  return (
    <SlideIn open={dialog !== null} onClose={onClose} title={dialog ? TITLES[dialog.kind] : ''} width={560}>
      {dialog?.kind === 'split' && (
        <SplitEditor
          transaction={dialog.transaction}
          groups={groups}
          categories={categories}
          transferAccounts={transferTargets(accounts, dialog.transaction.accountId)}
          onSave={(splits) => {
            onSplit(dialog.transaction.id, splits);
            onClose();
          }}
        />
      )}
      {dialog?.kind === 'edit' && (
        <EditTransactionForm
          transaction={dialog.transaction}
          accounts={accounts ?? []}
          groups={groups}
          categories={categories}
          onSplit={() => {
            onDialog({ kind: 'split', transaction: dialog.transaction });
          }}
          onDone={onClose}
        />
      )}
      {dialog?.kind === 'rule' && <RuleForm rule={null} initial={ruleFrom(dialog.transaction)} onDone={onClose} />}
      {dialog?.kind === 'why' && <WhyCategory transaction={dialog.transaction} categories={categories} accounts={accounts} />}
      {dialog?.kind === 'schedule' && <RecurringForm series={null} initial={scheduleFrom(dialog.transaction)} onDone={onClose} />}
    </SlideIn>
  );
}
