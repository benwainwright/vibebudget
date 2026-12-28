import { Button } from 'antd';
import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { NoMatches } from '#src/components/core/NoMatches.tsx';
import type { BudgetView } from './useBudgetView.ts';

type NothingFoundProperties = Readonly<Pick<BudgetView, 'search' | 'setSearch' | 'isSearching' | 'isFundedOnly' | 'setIsFundedOnly'>>;

export function NothingFound({ search, setSearch, isSearching, isFundedOnly, setIsFundedOnly }: NothingFoundProperties) {
  if (!isFundedOnly) {
    return <NoMatches what="categories" search={search} onSearch={setSearch} />;
  }
  const text = isSearching ? `No funded categories match “${search.trim()}”.` : 'No categories have money available this month.';
  return (
    <>
      <Announced atOnce text={text} />
      <EmptyPage
        action={
          <Button
            onClick={() => {
              setIsFundedOnly(false);
            }}
          >
            Show all categories
          </Button>
        }
      >
        {text}
      </EmptyPage>
    </>
  );
}
