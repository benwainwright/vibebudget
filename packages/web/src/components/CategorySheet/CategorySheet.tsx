import { CategoryChoices } from '#src/components/CategoryPicker/CategoryChoices.tsx';
import { CategorySearch } from '#src/components/CategoryPicker/CategorySearch.tsx';
import { useCategorySheet, type CategorySheetProperties } from './useCategorySheet.ts';

export function CategorySheet(properties: CategorySheetProperties) {
  const { search, setSearch, shown, pick } = useCategorySheet(properties);
  return (
    <>
      <CategorySearch search={search} setSearch={setSearch} />
      <CategoryChoices shown={shown} pick={pick} value={properties.value} />
    </>
  );
}
