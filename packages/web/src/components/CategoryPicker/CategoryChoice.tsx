import { GroupHeading } from '#src/components/GroupHeading.tsx';
import type { Choice } from './useCategoryChoices.ts';
import { Amount } from '#src/components/Amount.tsx';
import type { useCategoryPicker } from './useCategoryPicker.ts';
import type { CategoryPickerProperties } from './CategoryPicker.tsx';

interface CategoryChoiceProperties
  extends Pick<ReturnType<typeof useCategoryPicker>, 'shown' | 'pick'>, Pick<CategoryPickerProperties, 'value'> {
  readonly choice: Choice;
  readonly index: number;
}

export function CategoryChoice({ shown, pick, value, choice, index }: Readonly<CategoryChoiceProperties>) {
  return (
    <div>
      <GroupHeading before={shown[index - 1]?.group} group={choice.group} />
      <button
        type="button"
        role="option"
        aria-selected={choice.id === value}
        className="picker-option"
        onClick={() => {
          pick(choice);
        }}
      >
        <span>{choice.name}</span>
        {choice.available !== null && <Amount value={choice.available} />}
      </button>
    </div>
  );
}
