import { SearchBox } from '#src/components/core/SearchBox.tsx';
import type { PayeeList } from './usePayeeList.ts';

type PayeeSearchProperties = Readonly<Pick<PayeeList, 'search' | 'searchFor' | 'shown'>>;

export function PayeeSearch({ search, searchFor, shown }: PayeeSearchProperties) {
  return (
    <SearchBox
      what="payees"
      found={shown.length}
      placeholder="Search payees by name or tag"
      value={search}
      onChange={searchFor}
    />
  );
}
