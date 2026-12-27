import { CategoryField } from '#src/components/domain/categories/CategoryField/CategoryField.tsx';
import { splitNames } from '#src/lib/labels.ts';
import type { CategoryCellProperties } from './CategoryCell.tsx';

interface SplitCellProperties extends CategoryCellProperties {
  readonly onOpen: () => void;
}

export function SplitCell({ transaction, context, onOpen }: SplitCellProperties) {
  const names = splitNames({
    splits: transaction.splits,
    categories: context.categories,
    accounts: context.accounts,
  });
  return (
    <CategoryField
      label={`Category for ${transaction.payee}`}
      name={`Split: ${names}`}
      quiet
      opensPanel
      onOpen={onOpen}
    />
  );
}
