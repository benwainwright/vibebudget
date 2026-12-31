import { getMonthOf, type ToCategorise } from '@budget/core';
import { Button, Flex } from 'antd';
import { Link } from 'react-router';
import { searchLink } from '#src/lib/search-link.ts';

interface OtherWaysProperties {
  readonly item: ToCategorise;
  readonly next: ToCategorise | undefined;
  readonly onSkip: (next: ToCategorise) => void;
}

export function OtherWays({ item, next, onSkip }: OtherWaysProperties) {
  return (
    <Flex gap={8} align="center" wrap>
      {next && (
        <Button
          onClick={() => {
            onSkip(next);
          }}
          aria-label="Skip this one"
        >
          Skip
        </Button>
      )}
      <Link to={searchLink(`category = none and month = ${getMonthOf(item.date)}`)}>Split it, or make it a transfer, in Transactions</Link>
    </Flex>
  );
}
