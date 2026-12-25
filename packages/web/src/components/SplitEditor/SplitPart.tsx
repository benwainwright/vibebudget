import { Flex } from 'antd';
import { fromChoice } from '#src/components/CategorySelect/category-options.tsx';
import { PayeeField } from '#src/components/PayeeField/PayeeField.tsx';
import { SplitCategory } from './SplitCategory.tsx';
import { SplitAmount } from './SplitAmount.tsx';
import type { Line, Properties } from './types.ts';
import type { useSplitEditor } from './useSplitEditor.ts';

interface SplitPartProperties
  extends
    Pick<ReturnType<typeof useSplitEditor>, 'change' | 'parsed' | 'lines' | 'setLines'>,
    Pick<Properties, 'transaction' | 'groups' | 'categories' | 'transferAccounts'> {
  readonly index: number;
  readonly line: Line;
}

export function SplitPart({ transaction, ...part }: Readonly<SplitPartProperties>) {
  const { change, index, line } = part;
  const isTransfer = fromChoice(line.choice).transferAccountId !== null;
  return (
    <Flex align="flex-end" gap={8} wrap data-testid={`split-${String(index)}`}>
      {!isTransfer && (
        <PayeeField
          label={`Payee ${String(index + 1)}`}
          placeholder={transaction.payee}
          value={line.payee}
          width={140}
          onChange={(payee) => {
            change(index, { payee });
          }}
        />
      )}
      <SplitCategory {...part} />
      <SplitAmount {...part} />
    </Flex>
  );
}
