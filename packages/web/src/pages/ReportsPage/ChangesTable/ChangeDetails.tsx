import { hasText } from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatShortMonth } from '#src/lib/format.ts';
import { ChangeRows } from './ChangeRows.tsx';
import type { useChangesTable } from './useChangesTable.ts';

type ChangeDetailsProperties = Readonly<Pick<ReturnType<typeof useChangesTable>, 'comparison' | 'open'>>;

export function ChangeDetails({ comparison, open }: ChangeDetailsProperties) {
  const { recordsStart } = comparison;
  return (
    <Flex vertical gap={16}>
      <ChangeRows comparison={comparison} open={open} />
      {hasText(recordsStart) && (
        <Muted small>
          Nothing is recorded before {formatShortMonth(recordsStart)}, so spending looks as though it went up more than it did. Try shorter
          dates.
        </Muted>
      )}
    </Flex>
  );
}
