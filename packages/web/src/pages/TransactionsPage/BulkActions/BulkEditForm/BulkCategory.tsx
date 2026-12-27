import {
  NONE,
  plainChoice,
} from '#src/components/domain/categories/CategorySelect/category-choice.ts';
import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';
import type { BulkProperties } from '#src/pages/TransactionsPage/BulkActions/types.ts';
import { KEEP } from './bulk-choices.ts';
import type { useBulkEditForm } from './useBulkEditForm.ts';

interface BulkCategoryProperties
  extends
    Pick<ReturnType<typeof useBulkEditForm>, 'category' | 'setCategory'>,
    Pick<BulkProperties, 'context'> {
  readonly error: string | undefined;
}

const FIRST = [plainChoice({ id: KEEP, name: 'Leave as it is' }), NONE];

export function BulkCategory({
  category,
  setCategory,
  context,
  error,
}: Readonly<BulkCategoryProperties>) {
  const { accounts = [] } = context;
  return (
    <CategorySelect
      label="Category"
      error={error}
      value={category ?? NONE.id}
      onChange={setCategory}
      first={FIRST}
      isRequired
      transferAccounts={accounts.filter((account) => !account.closed)}
    />
  );
}
