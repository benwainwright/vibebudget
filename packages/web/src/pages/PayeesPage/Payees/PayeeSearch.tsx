import { SearchOutlined } from '@ant-design/icons';
import { Input } from 'antd';
import type { PayeeList } from './usePayeeList.ts';

type PayeeSearchProperties = Readonly<Pick<PayeeList, 'search' | 'searchFor'>>;

export function PayeeSearch({ search, searchFor }: PayeeSearchProperties) {
  return (
    <Input
      placeholder="Search payees by name or tag"
      aria-label="Search payees"
      prefix={<SearchOutlined aria-hidden />}
      value={search}
      onChange={(event) => {
        searchFor(event.currentTarget.value);
      }}
      allowClear
    />
  );
}
