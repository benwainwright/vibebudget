import { FocusOnceOpen } from '#src/components/core/FocusOnceOpen/FocusOnceOpen.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import { SearchBox } from '#src/components/core/SearchBox.tsx';
import type { ChoosingProperties } from '#src/components/domain/categories/CategorySelect/types.ts';
import styles from './CategorySheet.module.css';
import { SheetGroup } from './SheetGroup.tsx';
import { useCategorySheet } from './useCategorySheet.ts';
import { useOptionKeys } from './useOptionKeys.ts';

export function CategorySheet(properties: ChoosingProperties) {
  const { search, setSearch, shown, groups, onPick } = useCategorySheet(properties);
  const { sheet, ...stops } = useOptionKeys(shown, properties.value);
  const picking = { ...stops, onPick, chosen: properties.value };
  return (
    <div ref={sheet} className={styles['sheet']}>
      <div className={styles['search']}>
        <FocusOnceOpen>
          <SearchBox what="categories" found={shown.length} value={search} onChange={setSearch} />
        </FocusOnceOpen>
      </div>
      <div className={styles['none']}>{shown.length === 0 && <NoMatches what="categories" search={search} onSearch={setSearch} />}</div>
      <div role="listbox" aria-label="Categories" className={styles['choices']}>
        {groups.map((group, index) => (
          <SheetGroup key={group.name} {...group} isFirst={index === 0} {...picking} />
        ))}
      </div>
    </div>
  );
}
