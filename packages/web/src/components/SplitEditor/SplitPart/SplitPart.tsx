import { Flex } from 'antd';
import { fromChoice } from '../../CategorySelect/category-options.tsx';
import { PayeeField } from '../../PayeeField/PayeeField.tsx';
import { SplitCategory } from '../SplitCategory/SplitCategory.tsx';
import { SplitAmount } from '../SplitAmount/SplitAmount.tsx';
import type { Line, Properties } from '../SplitEditor.tsx';
import type { useSplitEditor } from '../useSplitEditor.ts';

interface SplitPartProperties
  extends
    Pick<ReturnType<typeof useSplitEditor>, 'change' | 'parsed' | 'lines' | 'setLines'>,
    Pick<Properties, 'transaction' | 'groups' | 'categories' | 'transferAccounts'> {
  readonly index: number;
  readonly line: Line;
}

export function SplitPart({
  change,
  parsed,
  lines,
  setLines,
  transaction,
  groups,
  categories,
  transferAccounts,
  index,
  line,
}: Readonly<SplitPartProperties>) {
  return (
    <Flex align="flex-end" gap={8} wrap data-testid={`split-${String(index)}`}>
      {fromChoice(line.choice).transferAccountId === null && (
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
      <SplitCategory
        change={change}
        groups={groups}
        categories={categories}
        transferAccounts={transferAccounts}
        index={index}
        line={line}
      />
      <SplitAmount parsed={parsed} change={change} lines={lines} setLines={setLines} index={index} line={line} />
    </Flex>
  );
}
