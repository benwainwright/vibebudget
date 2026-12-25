import { SplitButtons } from './SplitButtons/SplitButtons.tsx';
import { LeftToSplit } from './LeftToSplit/LeftToSplit.tsx';
import { SplitPart } from './SplitPart/SplitPart.tsx';

import { type Transaction, type CategoryGroup, type Category, type Account, type Split } from '@budget/core';

import { Flex, Typography } from 'antd';
import { money } from '../../lib/format.ts';

import { useSplitEditor } from './useSplitEditor.ts';

export interface Line {
  choice: string | null;
  amount: string;
  payee: string;
}

export interface Properties {
  readonly transaction: Transaction;
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
  readonly transferAccounts: Account[];
  readonly onSave: (splits: Split[]) => void;
}

export function SplitEditor({ transaction, groups, categories, transferAccounts, onSave }: Properties) {
  const { lines, setLines, parsed, left, isValid, change, submit } = useSplitEditor({ transaction, onSave });

  return (
    <form onSubmit={submit} aria-label="Split">
      <Flex vertical gap={16}>
        <Typography.Text>
          {transaction.payee}: {money(transaction.amount)}
        </Typography.Text>
        {lines.map((line, index) => (
          <SplitPart
            key={index}
            change={change}
            parsed={parsed}
            lines={lines}
            setLines={setLines}
            transaction={transaction}
            groups={groups}
            categories={categories}
            transferAccounts={transferAccounts}
            index={index}
            line={line}
          />
        ))}
        <LeftToSplit setLines={setLines} lines={lines} left={left} />
        <SplitButtons isValid={isValid} transaction={transaction} onSave={onSave} />
      </Flex>
    </form>
  );
}
