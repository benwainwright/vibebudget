import type { Choice } from '../useCategoryChoices.ts';
import { Amount } from '../../Amount/Amount.tsx';
import type { useCategoryPicker } from '../useCategoryPicker.ts';
import type { CategoryPickerProperties } from '../CategoryPicker.tsx';

interface CategoryChoiceProperties
  extends Pick<ReturnType<typeof useCategoryPicker>, 'shown' | 'pick'>, Pick<CategoryPickerProperties, 'value'> {
  readonly choice: Choice;
  readonly index: number;
}

export function CategoryChoice({ shown, pick, value, choice, index }: Readonly<CategoryChoiceProperties>) {
  return (
    <div>
      {(index === 0 || shown[index - 1]?.group !== choice.group) && <div className="picker-group">{choice.group}</div>}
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
