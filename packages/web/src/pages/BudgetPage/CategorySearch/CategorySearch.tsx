import { Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';

interface CategorySearchProperties {
  readonly search: string;
  readonly setSearch: (search: string) => void;
}

export function CategorySearch({ search, setSearch }: CategorySearchProperties) {
  return (
    <Input
      placeholder="Search categories"
      aria-label="Search categories"
      prefix={<SearchOutlined aria-hidden />}
      value={search}
      onChange={(event) => {
        setSearch(event.currentTarget.value);
      }}
      allowClear
    />
  );
}
