import { Flex, Segmented, Input } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import type { usePayeeReport } from '../usePayeeReport.ts';

type PayeeFiltersProperties = Readonly<
  Pick<ReturnType<typeof usePayeeReport>, 'grouping' | 'setGrouping' | 'what' | 'search' | 'setSearch'>
>;

export function PayeeFilters({ grouping, setGrouping, what, search, setSearch }: PayeeFiltersProperties) {
  return (
    <Flex gap={12} align="center" wrap>
      <Segmented<'payee' | 'tag'>
        aria-label="Add up by"
        value={grouping}
        onChange={setGrouping}
        options={[
          { value: 'payee', label: 'Payee' },
          { value: 'tag', label: 'Payee tag' },
        ]}
      />
      <Input
        placeholder={`Find a ${what}`}
        aria-label={`Find a ${what}`}
        prefix={<SearchOutlined aria-hidden />}
        value={search}
        onChange={(event) => {
          setSearch(event.currentTarget.value);
        }}
        allowClear
        style={{ maxWidth: 320 }}
      />
    </Flex>
  );
}
