import { Flex, Typography } from 'antd';
import { SplitParts } from '#src/components/domain/transactions/SplitParts/SplitParts.tsx';
import { money } from '#src/lib/format.ts';
import { SplitButtons } from './SplitButtons.tsx';
import type { Properties } from './types.ts';
import { useSplitEditor } from './useSplitEditor.ts';

const FEWEST_PARTS = 2;

export function SplitEditor({ transaction, transferAccounts, onSave, onCancel }: Properties) {
  const { parts, setParts, total, problems, submit } = useSplitEditor({ transaction, onSave });
  return (
    <form onSubmit={submit} aria-label="Split">
      <Flex vertical gap={16}>
        <Typography.Text>
          {transaction.payee}: {money(transaction.amount)}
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
        <SplitButtons parts={parts} transaction={transaction} onSave={onSave} onCancel={onCancel} />
      </Flex>
    </form>
  );
}
