import { PlainButton } from '#src/components/core/PlainButton.tsx';
import { nameTip } from '#src/lib/tip.ts';
import type { PayeeSummary } from '@budget/core';
import { Flex, Tag } from 'antd';
import { CloseOutlined } from '@ant-design/icons';
import { Muted } from '#src/components/core/Muted.tsx';
import type { useSimilarPayees } from './useSimilarPayees.ts';

interface SimilarNamesProperties extends Pick<ReturnType<typeof useSimilarPayees>, 'notSame'> {
  readonly group: PayeeSummary[];
}

export function SimilarNames({ notSame, group }: Readonly<SimilarNamesProperties>) {
  return (
    <Flex gap={4} wrap style={{ flex: 1, minWidth: 200 }}>
      {group.map((payee) => (
        <Tag key={payee.name}>
          {payee.name} <Muted small>({payee.count})</Muted>{' '}
          <PlainButton
            {...nameTip(`Leave ${payee.name} out`)}
            onClick={() => {
              notSame.mutate({ group, leaveOut: payee.name });
            }}
          >
            <CloseOutlined aria-hidden />
          </PlainButton>
        </Tag>
      ))}
    </Flex>
  );
}
