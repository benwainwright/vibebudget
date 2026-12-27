import { MAX_TAGS } from '@budget/core';
import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import { Field } from '#src/components/core/Field.tsx';
import { tidyTags } from './tidy-tags.ts';
import { useTagsField } from './useTagsField.ts';

interface TagsFieldProperties {
  readonly value: string[];
  readonly onChange: (tags: string[]) => void;
}

export function TagsField({ value, onChange }: TagsFieldProperties) {
  const { options } = useTagsField();
  return (
    <Field label="Tags" optional description="Press Enter or comma after each tag. To find tagged transactions, search for tag = holiday.">
      {(control) => (
        <ChoiceList
          {...control}
          mode="tags"
          tokenSeparators={[',']}
          placeholder="holiday, work expenses"
          options={options}
          value={value}
          onChange={(tags: string[]) => {
            onChange(tidyTags(tags));
          }}
          maxCount={MAX_TAGS}
          allowClear
        />
      )}
    </Field>
  );
}
