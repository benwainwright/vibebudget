import { CategoryPicker } from '../../../components/CategoryPicker/CategoryPicker.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

type WholeCategoryProperties = Readonly<Pick<HandEntry, 'categoryId' | 'setCategoryId' | 'direction' | 'show' | 'problems'>>;

export function WholeCategory({ categoryId, setCategoryId, direction, show, problems }: WholeCategoryProperties) {
  return (
    <CategoryPicker
      label="Category"
      value={categoryId}
      onChange={setCategoryId}
      income={direction === 'in'}
      error={show(problems.category)}
    />
  );
}
