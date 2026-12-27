import { Field } from '#src/components/Field.tsx';
import { ChoiceList } from '#src/components/ChoiceList/ChoiceList.tsx';
import type { useBulkEditForm } from './useBulkEditForm.ts';

type TagsToRemoveProperties = Readonly<Pick<ReturnType<typeof useBulkEditForm>, 'theirTags' | 'tagsToRemove' | 'setRemoveTags'>>;

export function TagsToRemove({ theirTags, tagsToRemove, setRemoveTags }: TagsToRemoveProperties) {
  return (
    theirTags.length > 0 && (
      <Field label="Take off tags">
        {(control) => (
          <ChoiceList
            {...control}
            mode="multiple"
            options={theirTags.map((tag) => ({ value: tag, label: tag }))}
            value={tagsToRemove}
            onChange={setRemoveTags}
          />
        )}
      </Field>
    )
  );
}
