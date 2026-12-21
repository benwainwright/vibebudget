import type { Account, Category, CategoryGroup, Split, Transaction } from '@budget/core';
import { Modal } from 'antd';
import { EditTransactionForm } from '../../components/EditTransactionForm.tsx';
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

/** A dialog opened from a transaction's row, and the transaction it's for. */
export type DialogChoice = { kind: keyof typeof TITLES; transaction: Transaction } | null;

/** Splitting, editing, making a rule or schedule from a transaction, or seeing why it has its category. */
export function TransactionDialog({
  dialog,
  accounts,
  groups,
  categories,
  onSplit,
  onClose,
}: {
  dialog: DialogChoice;
  accounts: Account[] | undefined;
  groups: CategoryGroup[];
  categories: Category[];
  onSplit: (id: string, splits: Split[]) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      open={dialog !== null}
      onCancel={onClose}
      title={dialog ? TITLES[dialog.kind] : ''}
      width={dialog?.kind === 'split' ? 720 : 900}
      footer={null}
      destroyOnHidden
    >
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
      {dialog?.kind === 'edit' && <EditTransactionForm transaction={dialog.transaction} accounts={accounts ?? []} onDone={onClose} />}
      {dialog?.kind === 'rule' && <RuleForm rule={null} initial={ruleFrom(dialog.transaction)} onDone={onClose} />}
      {dialog?.kind === 'why' && <WhyCategory transaction={dialog.transaction} categories={categories} accounts={accounts} />}
      {dialog?.kind === 'schedule' && <RecurringForm series={null} initial={scheduleFrom(dialog.transaction)} onDone={onClose} />}
    </Modal>
  );
}
