import { Button } from 'antd';
import { Announced } from './Announced/Announced.tsx';
import { EmptyPage } from './EmptyPage.tsx';

interface NoMatchesProperties {
  readonly what: string;
  readonly search: string;
  readonly onSearch: (text: string) => void;
}

export function NoMatches({ what, search, onSearch }: NoMatchesProperties) {
  const text = `No ${what} match “${search.trim()}”.`;
  return (
    <>
      <Announced atOnce text={text} />
      <EmptyPage
        action={
          <Button
            onClick={() => {
              onSearch('');
            }}
          >
            Clear the search
          </Button>
        }
      >
        {text}
      </EmptyPage>
    </>
  );
}
