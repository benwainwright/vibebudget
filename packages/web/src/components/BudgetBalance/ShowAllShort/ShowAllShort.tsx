import { LISTED } from '../balance-text.ts';
import { Button } from 'antd';
import type { useBudgetBalance } from '../useBudgetBalance.ts';

type ShowAllShortProperties = Readonly<Pick<ReturnType<typeof useBudgetBalance>, 'short' | 'setAll' | 'all'>>;

export function ShowAllShort({ short, setAll, all }: ShowAllShortProperties) {
  return (
    short.length > LISTED && (
      <Button
        size="small"
        onClick={() => {
          setAll(!all);
        }}
      >
        {all ? 'Show fewer' : `Show all ${String(short.length)}`}
      </Button>
    )
  );
}
