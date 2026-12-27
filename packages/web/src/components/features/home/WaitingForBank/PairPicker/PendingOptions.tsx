import { Subtitle } from '#src/components/core/Subtitle.tsx';
import { originalPayee } from '@budget/core';
import { Flex, Tag } from 'antd';
import { formatDate } from '#src/lib/format.ts';
import { PairOption } from './PairOption.tsx';
import type { usePairPicker } from './usePairPicker.ts';

type PendingOptionsProperties = Readonly<
  Pick<
    ReturnType<typeof usePairPicker>,
    'pending' | 'accountName' | 'isOtherSplit' | 'choosePending'
  >
>;

export function PendingOptions({
  pending,
  accountName,
  isOtherSplit,
  choosePending,
}: PendingOptionsProperties) {
  return (
    <Flex vertical gap={4}>
      <Subtitle>Not settled yet</Subtitle>
      <div role="list" aria-label="The bank’s pending payments">
        {pending.map((payment) => (
          <PairOption
            key={`${payment.accountId} ${payment.importId}`}
            testId={`pending-option-${originalPayee(payment)}`}
            disabled={isOtherSplit(payment)}
            name={
              <>
                {originalPayee(payment)} <Tag>Pending</Tag>
              </>
            }
            detail={
              isOtherSplit(payment)
                ? 'A different amount: pair the split once it settles'
                : `${formatDate(payment.date)} · ${accountName(payment.accountId)}`
            }
            amount={payment.amount}
            onChoose={() => {
              choosePending(payment);
            }}
          />
        ))}
      </div>
    </Flex>
  );
}
