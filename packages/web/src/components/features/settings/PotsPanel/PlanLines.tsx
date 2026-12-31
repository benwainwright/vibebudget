import type { PotPlan } from '@budget/core';
import { Typography } from 'antd';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface PlanLinesProperties {
  readonly plan: PotPlan;
}

export function PlanLines({ plan }: PlanLinesProperties) {
  return (
    <>
      {plan.pots
        .filter((pot) => pot.keptByMinimum > 0)
        .map((pot) => (
          <Typography.Text key={pot.potId} type="warning">
            {formatMoneyAmount(pot.keptByMinimum)} stays in {pot.name}, to keep its {formatMoneyAmount(pot.minimum)} minimum.
          </Typography.Text>
        ))}
      {plan.transfers.map((transfer) => (
        <Typography.Text key={transfer.potId}>
          {transfer.amount > 0
            ? `${formatMoneyAmount(transfer.amount)} into ${transfer.name}`
            : `${formatMoneyAmount(-transfer.amount)} out of ${transfer.name}`}
        </Typography.Text>
      ))}
    </>
  );
}
