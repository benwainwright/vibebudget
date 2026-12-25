import { FocusOnceOpen } from '#src/components/FocusOnceOpen/FocusOnceOpen.tsx';
import { Input } from 'antd';
import type { useCategoryPicker } from './useCategoryPicker.ts';

type CategorySearchProperties = Readonly<Pick<ReturnType<typeof useCategoryPicker>, 'search' | 'setSearch'>>;

export function CategorySearch({ search, setSearch }: CategorySearchProperties) {
  return (
    <div style={{ padding: '12px 16px' }}>
      <FocusOnceOpen>
        <Input
          aria-label="Search categories"
          placeholder="Search categories"
          value={search}
          onChange={(event) => {
            setSearch(event.currentTarget.value);
          }}
          allowClear
        />
      </FocusOnceOpen>
    </div>
  );
}
