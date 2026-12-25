import { Empty } from 'antd';
import { CategoryChoice } from '../CategoryChoice/CategoryChoice.tsx';
import type { useCategoryPicker } from '../useCategoryPicker.ts';
import type { CategoryPickerProperties } from '../CategoryPicker.tsx';

type CategoryChoicesProperties = Readonly<
  Pick<ReturnType<typeof useCategoryPicker>, 'shown' | 'pick'> & Pick<CategoryPickerProperties, 'value'>
>;

export function CategoryChoices({ shown, pick, value }: CategoryChoicesProperties) {
  return (
    <div role="listbox" aria-label="Categories" style={{ overflowY: 'auto', flex: 1, overscrollBehavior: 'contain' }}>
      {shown.length === 0 && <Empty description="No category matches" />}
      {shown.map((choice, index) => (
        <CategoryChoice key={choice.id} shown={shown} pick={pick} value={value} choice={choice} index={index} />
      ))}
    </div>
  );
}
