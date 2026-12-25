import type { PayeeSummary } from '@budget/core';
import { Flex, Button } from 'antd';
import { SimilarNames } from '../SimilarNames/SimilarNames.tsx';
import { MergeCellsOutlined, CloseOutlined } from '@ant-design/icons';
import type { useSimilarPayees } from '../useSimilarPayees.ts';
import type { SimilarPayeesProperties } from '../SimilarPayees.tsx';

interface SimilarGroupProperties extends Pick<ReturnType<typeof useSimilarPayees>, 'notSame'>, Pick<SimilarPayeesProperties, 'onMerge'> {
  readonly group: PayeeSummary[];
}

export function SimilarGroup({ notSame, onMerge, group }: Readonly<SimilarGroupProperties>) {
  return (
    <Flex gap={8} align="center" wrap role="listitem" aria-label={group[0]?.name}>
      <SimilarNames notSame={notSame} group={group} />
      <Button
        size="small"
        type="primary"
        icon={<MergeCellsOutlined aria-hidden />}
        onClick={() => {
          onMerge(group);
        }}
      >
        Merge
      </Button>
      <Button
        size="small"
        icon={<CloseOutlined aria-hidden />}
        onClick={() => {
          notSame.mutate({ group });
        }}
      >
        Not the same
      </Button>
    </Flex>
  );
}
