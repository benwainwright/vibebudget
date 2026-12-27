import { CategorySelect } from '#src/components/domain/categories/CategorySelect/CategorySelect.tsx';
import { startSplit } from '#src/components/domain/transactions/SplitParts/parts.ts';
import { SplitItButton } from '#src/components/domain/transactions/SplitItButton.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

interface WholeCategoryProperties {
  readonly entry: HandEntry;
}

export function WholeCategory({ entry }: WholeCategoryProperties) {
  const { choice, setChoice, setParts, problems, show, transferAccounts } = entry;
  return (
    <>
      <CategorySelect
        label="Category"
        isRequired
        value={choice}
        onChange={setChoice}
        transferAccounts={transferAccounts}
        error={show(problems.category)}
      />
      <SplitItButton
        onClick={() => {
          setParts(startSplit(choice));
        }}
      />
    </>
  );
}
