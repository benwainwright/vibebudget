import { SearchBox } from '#src/components/SearchBox.tsx';
import type { PayeeList } from './usePayeeList.ts';

type PayeeSearchProperties = Readonly<Pick<PayeeList, 'search' | 'searchFor'>>;

export function PayeeSearch({ search, searchFor }: PayeeSearchProperties) {
  return <SearchBox label="Search payees" placeholder="Search payees by name or tag" value={search} onChange={searchFor} />;
}
