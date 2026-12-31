import { PanelForm } from '#src/components/core/PanelForm/PanelForm.tsx';
import { Typography } from 'antd';
import { SplitParts } from '#src/components/domain/transactions/SplitParts/SplitParts.tsx';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { SplitButtons } from './SplitButtons.tsx';
import type { Properties } from './types.ts';
import { useSplitEditor } from './useSplitEditor.ts';

const FEWEST_PARTS = 2;

export function SplitEditor({ transaction, transferAccounts, onSave, onCancel }: Properties) {
  const { parts, setParts, total, problems, submit } = useSplitEditor({ transaction, onSave });
  return (
    <PanelForm
      onSubmit={submit}
      aria-label="Split"
      buttons={<SplitButtons parts={parts} transaction={transaction} onSave={onSave} onCancel={onCancel} />}
    >
      <Typography.Text>
        {transaction.payee}: {formatMoneyAmount(transaction.amount)}
      </Typography.Text>
      <SplitParts
        parts={parts}
        onChange={setParts}
        total={total}
        problems={problems}
        fewest={FEWEST_PARTS}
        payee={transaction.payee}
        transferAccounts={transferAccounts}
      />
    </PanelForm>
  );
}
