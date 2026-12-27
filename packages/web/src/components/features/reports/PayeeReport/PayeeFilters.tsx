import { Flex, Segmented } from 'antd';
import { SearchBox } from '#src/components/core/SearchBox.tsx';
import type { usePayeeReport } from './usePayeeReport.ts';

type PayeeFiltersProperties = Readonly<
  Pick<
    ReturnType<typeof usePayeeReport>,
    'grouping' | 'setGrouping' | 'what' | 'search' | 'setSearch' | 'shown'
  >
>;

export function PayeeFilters({
  grouping,
  setGrouping,
  what,
  search,
  setSearch,
  shown,
}: PayeeFiltersProperties) {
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
      <div style={{ width: 320, maxWidth: '100%' }}>
        <SearchBox what={`${what}s`} found={shown.length} value={search} onChange={setSearch} />
      </div>
    </Flex>
  );
}
