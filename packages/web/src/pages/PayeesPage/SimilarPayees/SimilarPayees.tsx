import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { SimilarGroup } from './SimilarGroup.tsx';

import type { PayeeSummary } from '@budget/core';

import { Card, Flex, Button } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';

import { useSimilarPayees } from './useSimilarPayees.ts';

const SUGGESTIONS_AT_ONCE = 5;

export interface SimilarPayeesProperties {
  readonly groups: PayeeSummary[][];
  readonly onMerge: (payees: PayeeSummary[]) => void;
}

export function SimilarPayees({ groups, onMerge }: SimilarPayeesProperties) {
  const { all, setAll, notSame } = useSimilarPayees();
  return (
    <Card
      size="small"
      title={
        <CardTitle>{`${String(groups.length)} payee${groups.length === 1 ? '' : 's'} may have more than one name`}</CardTitle>
      }
    >
      <Flex vertical gap={8} role="list" aria-label="Payees to merge">
        <Muted small>
          Some names not the same as the rest? Leave them out with their ✕, then merge the others.
        </Muted>
        {(all ? groups : groups.slice(0, SUGGESTIONS_AT_ONCE)).map((group) => (
          <SimilarGroup
            key={group.map((payee) => payee.name).join('\n')}
            notSame={notSame}
            onMerge={onMerge}
            group={group}
          />
        ))}
        {!all && groups.length > SUGGESTIONS_AT_ONCE && (
          <Button
            type="link"
            style={{ alignSelf: 'flex-start', padding: 0 }}
            onClick={() => {
              setAll(true);
            }}
          >
            Show all {groups.length}
          </Button>
        )}
      </Flex>
    </Card>
  );
}
