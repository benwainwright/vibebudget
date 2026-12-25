import { Field } from '../../../../components/Field.tsx';
import { Select } from 'antd';
import { tidyTags } from '../../../../components/EditTransactionForm/tidy-tags.ts';
import { MAX_TAGS } from '@budget/core';
import type { useBulkEditForm } from './useBulkEditForm.ts';

type TagsToAddProperties = Readonly<Pick<ReturnType<typeof useBulkEditForm>, 'tagsToAdd' | 'setAddTags' | 'knownTags'>>;

export function TagsToAdd({ tagsToAdd, setAddTags, knownTags }: TagsToAddProperties) {
  return (
    <Field label="Add tags">
      {(id) => (
        <Select
          id={id}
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
