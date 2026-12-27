import { ruleFrom, scheduleFrom } from '#src/lib/from-transaction.ts';
import { RecurringForm } from '#src/components/domain/payments/RecurringForm/RecurringForm.tsx';
import { RuleForm } from '#src/components/domain/rules/RuleForm/RuleForm.tsx';
import { WhyCategory } from '#src/components/domain/transactions/WhyCategory/WhyCategory.tsx';
import { DeleteDialog } from './DeleteDialog.tsx';
import { EditDialog } from './EditDialog.tsx';
import { SplitDialog } from './SplitDialog.tsx';
import { sayRuleAdded, sayScheduleAdded } from './say-added.ts';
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
      return (
        <RuleForm
          rule={null}
          initial={ruleFrom(transaction)}
          onAdded={sayRuleAdded}
          onDone={properties.onClose}
        />
      );
    }
    case 'why': {
      return <WhyCategory {...properties} transaction={transaction} />;
    }
    case 'delete': {
      return (
        <DeleteDialog
          transaction={transaction}
          accounts={properties.accounts}
          onClose={properties.onClose}
        />
      );
    }
    case 'schedule': {
      return (
        <RecurringForm
          series={null}
          initial={scheduleFrom(transaction)}
          onAdded={sayScheduleAdded}
          onDone={properties.onClose}
        />
      );
    }
  }
}
