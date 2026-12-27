import { type PayeeSummary, MAX_TAGS } from '@budget/core';

import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import { SavedUnder } from '#src/components/core/SavedNote/SavedUnder.tsx';
import { tidyTags } from '#src/components/domain/transactions/EditTransactionForm/tidy-tags.ts';
import { usePayeeTags } from './usePayeeTags.ts';

export interface PayeeTagsProperties {
  readonly payee: PayeeSummary;
  readonly known: string[];
  readonly autoFocus: boolean;
}

export function PayeeTags({ payee, known, autoFocus }: PayeeTagsProperties) {
  const { save } = usePayeeTags({ payee });
  return (
    <SavedUnder saving={save}>
      <ChoiceList
        aria-label={`Tags for ${payee.name}`}
        mode="tags"
        autoFocus={autoFocus}
        size="small"
        variant="borderless"
        tokenSeparators={[',']}
        placeholder="Add tags"
        options={known.map((tag) => ({ value: tag, label: tag }))}
        value={payee.tags}
        onChange={(value: string[]) => {
          save.mutate(tidyTags(value));
        }}
        maxCount={MAX_TAGS}
        style={{ minWidth: 160 }}
      />
    </SavedUnder>
  );
}
