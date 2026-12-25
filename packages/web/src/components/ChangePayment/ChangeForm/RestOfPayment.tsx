import styles from './ChangeForm.module.css';
import type { Minor } from '@budget/core';
import { Flex, Typography } from 'antd';
import { CategorySelect } from '#src/components/CategorySelect/CategorySelect.tsx';
import { Amount } from '#src/components/Amount.tsx';
import { Muted } from '#src/components/Muted.tsx';
import type { useChangeForm } from './useChangeForm.ts';

type RestOfPaymentProperties = Readonly<
  Pick<ReturnType<typeof useChangeForm>, 'isSplit' | 'picker' | 'restTo' | 'setRestTo' | 'isBlank' | 'rest' | 'sign'>
>;

function restProblem(isBlank: boolean, rest: Minor) {
  if (isBlank) {
    return 'Enter the whole amount to split it';
  }
  return rest <= 0 ? 'The parts leave nothing for the rest' : null;
}

export function RestOfPayment({ isSplit, picker, restTo, setRestTo, isBlank, rest, sign }: RestOfPaymentProperties) {
  const problem = restProblem(isBlank, rest);
  return (
    isSplit && (
      <Flex vertical gap={4} className={styles['sheetPart']} data-testid="rest">
        <CategorySelect {...picker} label="The rest goes to" value={restTo} onChange={setRestTo} />
        <Typography.Text>
          {problem ? <Typography.Text type="danger">{problem}</Typography.Text> : <Amount value={sign * rest} strong />}
        </Typography.Text>
        <Muted small>If it comes to a different amount, the difference goes here.</Muted>
      </Flex>
    )
  );
}
