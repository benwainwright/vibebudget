import { Field } from '#src/components/core/Field.tsx';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import { tidyTags } from '#src/components/domain/transactions/EditTransactionForm/tidy-tags.ts';
import { MAX_TAGS } from '@budget/core';
import type { useBulkEditForm } from './useBulkEditForm.ts';

type TagsToAddProperties = Readonly<
  Pick<ReturnType<typeof useBulkEditForm>, 'tagsToAdd' | 'setAddTags' | 'knownTags'>
>;

export function TagsToAdd({ tagsToAdd, setAddTags, knownTags }: TagsToAddProperties) {
  return (
    <Field label="Add tags">
      {(control) => (
        <ChoiceList
          {...control}
          mode="tags"
          tokenSeparators={[',']}
          options={knownTags.map((tag) => ({ value: tag, label: tag }))}
          value={tagsToAdd}
          onChange={(value: string[]) => {
            setAddTags(tidyTags(value));
          }}
          maxCount={MAX_TAGS}
        />
      )}
    </Field>
  );
}
