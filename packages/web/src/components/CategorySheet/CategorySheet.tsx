import { FocusOnceOpen } from '#src/components/FocusOnceOpen/FocusOnceOpen.tsx';
import { NoMatches } from '#src/components/NoMatches.tsx';
import { SearchBox } from '#src/components/SearchBox.tsx';
import type { ChoosingProperties } from '#src/components/CategorySelect/types.ts';
import styles from './CategorySheet.module.css';
import { SheetChoice } from './SheetChoice.tsx';
import { useCategorySheet } from './useCategorySheet.ts';

export function CategorySheet(properties: ChoosingProperties) {
  const { search, setSearch, shown, pick } = useCategorySheet(properties);
  return (
    <>
      <div className={styles['search']}>
        <FocusOnceOpen>
          <SearchBox what="categories" found={shown.length} value={search} onChange={setSearch} />
        </FocusOnceOpen>
      </div>
      {shown.length === 0 && (
        <div className={styles['none']}>
          <NoMatches what="categories" search={search} />
        </div>
      )}
      <div role="listbox" aria-label="Categories" className={styles['choices']}>
        {shown.map((choice, index) => (
          <SheetChoice
            key={choice.id}
            before={shown[index - 1]?.group}
            choice={choice}
            isChosen={choice.id === properties.value}
            onPick={pick}
          />
        ))}
      </div>
    </>
  );
}
