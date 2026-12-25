import { Flex, Input } from 'antd';
import { SettleOption } from '../SettleOption/SettleOption.tsx';
import { Muted } from '../../../Muted/Muted.tsx';
import type { useSettle } from '../useSettle.ts';

const SHOWN = 10;

type SettleOptionsProperties = Readonly<
  Pick<ReturnType<typeof useSettle>, 'options' | 'search' | 'setSearch' | 'found' | 'choose' | 'accountName'>
>;

export function SettleOptions({ options, search, setSearch, found, choose, accountName }: SettleOptionsProperties) {
  return (
    options.data &&
    options.data.length > 0 && (
      <Flex vertical gap={8}>
        <Input
          allowClear
          placeholder="Search payee or amount"
          aria-label="Search transactions"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
        />
        <div role="list" aria-label="Transactions it could be">
          {found.slice(0, SHOWN).map((option) => (
            <SettleOption key={option.id} choose={choose} accountName={accountName} option={option} />
          ))}
        </div>
        {found.length === 0 && <Muted small>Nothing matches that search.</Muted>}
        {found.length > SHOWN && <Muted small>{found.length - SHOWN} more. Search to find them.</Muted>}
      </Flex>
    )
  );
}
