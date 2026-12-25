import type { PayeeSummary } from '@budget/core';
import { Flex, Tag } from 'antd';
import { CloseOutlined } from '@ant-design/icons';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import type { useSimilarPayees } from '../useSimilarPayees.ts';

interface SimilarNamesProperties extends Pick<ReturnType<typeof useSimilarPayees>, 'notSame'> {
  readonly group: PayeeSummary[];
}

export function SimilarNames({ notSame, group }: Readonly<SimilarNamesProperties>) {
  return (
    <Flex gap={4} wrap style={{ flex: 1, minWidth: 200 }}>
      {group.map((payee) => (
        <Tag
          key={payee.name}
          closable
          closeIcon={<CloseOutlined aria-label={`Leave ${payee.name} out`} />}
          onClose={(event) => {
            event.preventDefault();
            notSame.mutate({ group, leaveOut: payee.name });
          }}
        >
          {payee.name} <Muted small>({payee.count})</Muted>
        </Tag>
      ))}
    </Flex>
  );
}
