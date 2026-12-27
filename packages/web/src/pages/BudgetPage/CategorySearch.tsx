import { SearchBox } from '#src/components/core/SearchBox.tsx';

interface CategorySearchProperties {
  readonly found: number;
  readonly search: string;
  readonly setSearch: (search: string) => void;
}

export function CategorySearch({ found, search, setSearch }: CategorySearchProperties) {
  return <SearchBox what="categories" found={found} value={search} onChange={setSearch} />;
}
