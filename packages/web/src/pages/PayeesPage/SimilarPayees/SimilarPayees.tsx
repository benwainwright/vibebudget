import type { PayeeSummary } from '@budget/core';
import { useState } from 'react';
import { useOptimistic } from '../../../queries/useOptimistic.ts';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { updateList } from '../../../cache/lists.ts';
import { Card, Flex, Tag, Button } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { CloseOutlined, MergeCellsOutlined } from '@ant-design/icons';

const SUGGESTIONS_AT_ONCE = 5;

export function SimilarPayees({ groups, onMerge }: { groups: PayeeSummary[][]; onMerge: (payees: PayeeSummary[]) => void }) {
  const [all, setAll] = useState(false);
  const notSame = useOptimistic({
    mutationFn: ({ group, leaveOut }: { group: PayeeSummary[]; leaveOut?: string }) => {
      const names = group.map((payee) => payee.name);
      return unwrap(
        client.payees['not-same'].$post({
          json: leaveOut ? { payee: leaveOut, others: names.filter((name) => name !== leaveOut) } : { payees: names },
        }),
      );
    },
    affects: [['payees', 'similar']],
    update: (queryClient, { group, leaveOut }) => {
      updateList<PayeeSummary[]>({
        queryClient,
        queryKey: ['payees', 'similar'],
        change: (list) =>
          list
            .map((other) =>
              other[0]?.name === group[0]?.name ? (leaveOut ? other.filter((payee) => payee.name !== leaveOut) : []) : other,
            )
            .filter((other) => other.length > 1),
      });
    },
  });
  return (
    <Card size="small" title={`${String(groups.length)} payee${groups.length === 1 ? '' : 's'} may have more than one name`}>
      <Flex vertical gap={8} role="list" aria-label="Payees to merge">
        <Muted small>Some names not the same as the rest? Leave them out with their ✕, then merge the others.</Muted>
        {(all ? groups : groups.slice(0, SUGGESTIONS_AT_ONCE)).map((group) => (
          <Flex key={group.map((payee) => payee.name).join('\n')} gap={8} align="center" wrap role="listitem" aria-label={group[0]?.name}>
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
