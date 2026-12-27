import { CheckCircleTwoTone, CloseCircleTwoTone } from '@ant-design/icons';
import { definedOnly, type Forecast } from '@budget/core';
import { Flex, Typography } from 'antd';
import {
  balanceReason,
  balanceTitle,
  firstShort,
} from '#src/components/domain/forecast/BudgetBalance/balance-text.ts';

interface BalanceVerdictProperties {
  readonly funding: Forecast['funding'];
}

export function BalanceVerdict({ funding }: BalanceVerdictProperties) {
  return (
    <>
      <Flex gap={8} align="center">
        {funding.balances ? (
          <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
        ) : (
          <CloseCircleTwoTone aria-hidden twoToneColor="#ff4d4f" />
        )}
        <Typography.Text strong {...definedOnly({ type: funding.balances ? undefined : 'danger' })}>
          {balanceTitle(funding)}
        </Typography.Text>
      </Flex>
      <Typography.Text>
        {balanceReason(funding)} {funding.gaps[0] && firstShort(funding.gaps[0])}
      </Typography.Text>
    </>
  );
}
