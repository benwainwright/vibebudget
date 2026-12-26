import { Flex, Typography } from 'antd';
import { money } from '#src/lib/format.ts';
import { LeftToSplit } from './LeftToSplit.tsx';
import { SplitButtons } from './SplitButtons.tsx';
import { SplitPart } from './SplitPart.tsx';
import type { Properties } from './types.ts';
import { useSplitEditor } from './useSplitEditor.ts';

export function SplitEditor({ onSave, onCancel, ...properties }: Properties) {
  const { transaction } = properties;
  const { submit, ...editor } = useSplitEditor({ transaction, onSave });
  return (
    <form onSubmit={submit} aria-label="Split">
      <Flex vertical gap={16}>
        <Typography.Text>
          {transaction.payee}: {money(transaction.amount)}
        </Typography.Text>
        {editor.lines.map((line, index) => (
          <SplitPart key={index} {...properties} {...editor} index={index} line={line} />
        ))}
        <LeftToSplit {...editor} />
        <SplitButtons {...editor} transaction={transaction} onSave={onSave} onCancel={onCancel} />
      </Flex>
    </form>
  );
}
