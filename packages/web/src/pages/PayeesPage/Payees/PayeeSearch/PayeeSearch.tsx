import type { usePayeeList } from '../usePayeeList.ts';
import { Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';

interface PayeeSearchProperties {
  readonly search: ReturnType<typeof usePayeeList>['search'];
  readonly setSearched: ReturnType<typeof usePayeeList>['setSearched'];
  readonly setSearch: ReturnType<typeof usePayeeList>['setSearch'];
}

export function PayeeSearch({ search, setSearched, setSearch }: PayeeSearchProperties) {
  return (
    <Input
      placeholder="Search payees by name or tag"
      aria-label="Search payees"
      prefix={<SearchOutlined aria-hidden />}
      value={search}
      onChange={(event) => {
        setSearched(true);
        setSearch(event.currentTarget.value);
      }}
      allowClear
    />
  );
}
