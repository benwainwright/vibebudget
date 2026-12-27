import { SearchBox } from '#src/components/SearchBox.tsx';

interface CategorySearchProperties {
  readonly search: string;
  readonly setSearch: (search: string) => void;
}

export function CategorySearch({ search, setSearch }: CategorySearchProperties) {
  return <SearchBox label="Search categories" value={search} onChange={setSearch} />;
}
