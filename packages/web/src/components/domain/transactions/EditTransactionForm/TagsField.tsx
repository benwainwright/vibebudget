import { Field } from '#src/components/core/Field.tsx';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import { tidyTags } from './tidy-tags.ts';
import { MAX_TAGS } from '@budget/core';
import type { useEditTransactionForm } from './useEditTransactionForm.ts';

type TagsFieldProperties = Readonly<
  Pick<ReturnType<typeof useEditTransactionForm>, 'known' | 'tags' | 'setTags'>
>;

export function TagsField({ known, tags, setTags }: TagsFieldProperties) {
  return (
    <Field
      label="Tags"
      optional
      description="Press Enter or comma after each tag. To find tagged transactions, search for tag = holiday."
    >
      {(control) => (
        <ChoiceList
          {...control}
          mode="tags"
          tokenSeparators={[',']}
          placeholder="holiday, work expenses"
          options={(known.data ?? []).map((item) => ({ value: item.tag, label: item.tag }))}
          value={tags}
          onChange={(value: string[]) => {
            setTags(tidyTags(value));
          }}
          maxCount={MAX_TAGS}
          allowClear
        />
      )}
    </Field>
  );
}
