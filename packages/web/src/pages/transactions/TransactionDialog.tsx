import type { Account, Category, CategoryGroup, Split, Transaction } from '@budget/core';
import { EditTransactionForm } from '../../components/EditTransactionForm.tsx';
import { SlideIn } from '../../components/SlideIn.tsx';
import { SplitEditor } from '../../components/SplitEditor.tsx';
import { ruleFrom, scheduleFrom } from '../../fromTransaction.ts';
import { RecurringForm } from '../schedules/RecurringForm.tsx';
import { RuleForm } from '../RulesPage.tsx';
import { transferTargets } from './rows.tsx';
import { WhyCategory } from './WhyCategory.tsx';

const TITLES = {
  split: 'Split across categories',
  rule: 'Create a rule',
  schedule: 'Schedule this',
  edit: 'Edit transaction',
  why: 'Why this category?',
} as const;

/** A panel opened from a transaction's row, and the transaction it's for. */
export type DialogChoice = { kind: keyof typeof TITLES; transaction: Transaction } | null;

/** Splitting, editing, making a rule or schedule from a transaction, or seeing why it has its category. */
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
  /** Opens another of these in place of this one. */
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
