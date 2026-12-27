import type { PotPlan } from '@budget/core';
import { Typography } from 'antd';
import { money } from '#src/lib/format.ts';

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
            {money(pot.keptByMinimum)} stays in {pot.name}, to keep its {money(pot.minimum)}{' '}
            minimum.
          </Typography.Text>
        ))}
      {plan.transfers.map((transfer) => (
        <Typography.Text key={transfer.potId}>
          {transfer.amount > 0
            ? `${money(transfer.amount)} into ${transfer.name}`
            : `${money(-transfer.amount)} out of ${transfer.name}`}
        </Typography.Text>
      ))}
    </>
  );
}
