import { CheckCircleTwoTone, CloseCircleTwoTone } from '@ant-design/icons';
import { pickDefined, type Forecast } from '@budget/core';
import { Flex, Typography } from 'antd';
import { getBalanceReason, describeBalanceTitle, getFirstShort } from '#src/components/domain/forecast/BudgetBalance/balance-text.ts';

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
        <Typography.Text strong {...pickDefined({ type: funding.balances ? undefined : 'danger' })}>
          {describeBalanceTitle(funding)}
        </Typography.Text>
      </Flex>
      <Typography.Text>
        {getBalanceReason(funding)} {funding.gaps[0] && getFirstShort(funding.gaps[0])}
      </Typography.Text>
    </>
  );
}
