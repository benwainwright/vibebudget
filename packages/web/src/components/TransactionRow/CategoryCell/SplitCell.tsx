import { Input } from 'antd';
import { splitNames } from '../../../lib/labels.ts';
import type { CategoryCellProperties } from './CategoryCell.tsx';

interface SplitCellProperties extends CategoryCellProperties {
  readonly onOpen: () => void;
}

export function SplitCell({ transaction, context, onOpen }: SplitCellProperties) {
  const names = splitNames({ splits: transaction.splits, categories: context.categories, accounts: context.accounts });
  return (
    <Input
      aria-label={`Category for ${transaction.payee}`}
      value={`Split: ${names}`}
      readOnly
      size="small"
      style={{ cursor: 'pointer' }}
      onFocus={onOpen}
    />
  );
}
