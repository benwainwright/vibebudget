import { Flex } from 'antd';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import { SearchBox } from '#src/components/core/SearchBox.tsx';
import { SettleOption } from './SettleOption.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import type { useSettle } from './useSettle.ts';

const SHOWN = 10;

type SettleOptionsProperties = Readonly<
  Pick<
    ReturnType<typeof useSettle>,
    'options' | 'search' | 'setSearch' | 'found' | 'choose' | 'accountName'
  >
>;

export function SettleOptions({
  options,
  search,
  setSearch,
  found,
  choose,
  accountName,
}: SettleOptionsProperties) {
  return (
    options.data &&
    options.data.length > 0 && (
      <Flex vertical gap={8}>
        <SearchBox
          what="transactions"
          found={found.length}
          placeholder="Search transactions by payee or amount"
          value={search}
          onChange={setSearch}
        />
        <div role="list" aria-label="Transactions it could be">
          {found.slice(0, SHOWN).map((option) => (
            <SettleOption
              key={option.id}
              choose={choose}
              accountName={accountName}
              option={option}
            />
          ))}
        </div>
        {found.length === 0 && <NoMatches what="transactions" search={search} />}
        {found.length > SHOWN && (
          <Muted small>{found.length - SHOWN} more. Search to find them.</Muted>
        )}
      </Flex>
    )
  );
}
