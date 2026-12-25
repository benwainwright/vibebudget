import { Flex, Typography } from 'antd';
import { CategorySelect } from '../../../CategorySelect/CategorySelect.tsx';
import { Amount } from '../../../Amount/Amount.tsx';
import { Muted } from '../../../Muted/Muted.tsx';
import type { useChangeForm } from '../useChangeForm.ts';

type RestOfPaymentProperties = Readonly<
  Pick<ReturnType<typeof useChangeForm>, 'isSplit' | 'picker' | 'restTo' | 'setRestTo' | 'isBlank' | 'rest' | 'sign'>
>;

export function RestOfPayment({ isSplit, picker, restTo, setRestTo, isBlank, rest, sign }: RestOfPaymentProperties) {
  return (
    isSplit && (
      <Flex vertical gap={4} className="sheet-part" data-testid="rest">
        <CategorySelect {...picker} label="The rest goes to" value={restTo} onChange={setRestTo} />
        <Typography.Text>
          {isBlank ? (
            <Typography.Text type="danger">Enter the whole amount to split it</Typography.Text>
          ) : rest <= 0 ? (
            <Typography.Text type="danger">The parts leave nothing for the rest</Typography.Text>
          ) : (
            <Amount value={sign * rest} strong />
          )}
        </Typography.Text>
        <Muted small>If it comes to a different amount, the difference goes here.</Muted>
      </Flex>
    )
  );
}
