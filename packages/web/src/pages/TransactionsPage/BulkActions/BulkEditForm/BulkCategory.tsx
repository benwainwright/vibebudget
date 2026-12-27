import { NONE, plainChoice } from '#src/components/CategorySelect/category-choice.ts';
import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import type { BulkProperties } from '#src/pages/TransactionsPage/BulkActions/types.ts';
import { KEEP } from './bulk-choices.ts';
import type { useBulkEditForm } from './useBulkEditForm.ts';

type BulkCategoryProperties = Readonly<
  Pick<ReturnType<typeof useBulkEditForm>, 'category' | 'setCategory'> & Pick<BulkProperties, 'context'>
>;

const FIRST = [plainChoice({ id: KEEP, name: 'Leave as it is' }), NONE];

export function BulkCategory({ category, setCategory, context }: BulkCategoryProperties) {
  const { accounts = [] } = context;
  return (
    <CategorySelect
      label="Category"
      value={category ?? NONE.id}
      onChange={setCategory}
      first={FIRST}
      isRequired
      transferAccounts={accounts.filter((account) => !account.closed)}
    />
  );
}
