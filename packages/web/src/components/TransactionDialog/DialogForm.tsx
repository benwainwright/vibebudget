import { ruleFrom, scheduleFrom } from '../../lib/from-transaction.ts';
import { RecurringForm } from '../RecurringForm/RecurringForm.tsx';
import { RuleForm } from '../RuleForm/RuleForm.tsx';
import { WhyCategory } from '../WhyCategory/WhyCategory.tsx';
import { EditDialog } from './EditDialog.tsx';
import { SplitDialog } from './SplitDialog.tsx';
import type { DialogChoice, TransactionDialogProperties } from './TransactionDialog.tsx';

interface DialogFormProperties extends Omit<TransactionDialogProperties, 'dialog'> {
  readonly dialog: NonNullable<DialogChoice>;
}

export function DialogForm({ dialog, onSplit, onDialog, ...properties }: DialogFormProperties) {
  const { kind, transaction } = dialog;
  switch (kind) {
    case 'split': {
      return <SplitDialog {...properties} transaction={transaction} onSplit={onSplit} />;
    }
    case 'edit': {
      return <EditDialog {...properties} transaction={transaction} onDialog={onDialog} />;
    }
    case 'rule': {
      return <RuleForm rule={null} initial={ruleFrom(transaction)} onDone={properties.onClose} />;
    }
    case 'why': {
      return <WhyCategory {...properties} transaction={transaction} />;
    }
    case 'schedule': {
      return <RecurringForm series={null} initial={scheduleFrom(transaction)} onDone={properties.onClose} />;
    }
  }
}
