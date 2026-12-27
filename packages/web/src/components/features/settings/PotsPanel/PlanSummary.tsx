import { describeOverspent, type PotPlan, type PotSettings } from '@budget/core';
import { Flex, Typography } from 'antd';
import { money } from '#src/lib/format.ts';
import { PlanLines } from './PlanLines.tsx';

interface PlanSummaryProperties {
  readonly plan: PotPlan;
  readonly settings: PotSettings;
}

const hasSomethingToSay = ({ transfers, heldBack, pots, overspent }: PotPlan) =>
  overspent.length > 0 ||
  transfers.length > 0 ||
  heldBack > 0 ||
  pots.some((pot) => pot.keptByMinimum > 0);

export function PlanSummary({ plan, settings }: PlanSummaryProperties) {
  if (!hasSomethingToSay(plan)) {
    return null;
  }
  return (
    <Flex vertical gap={4} data-testid="pot-plan">
      {plan.overspent.length > 0 && (
        <Typography.Text
          strong
        >{`Waiting to move money: ${describeOverspent(plan.overspent)}.`}</Typography.Text>
      )}
      {plan.transfers.length > 0 && (
        <Typography.Text strong>
          {settings.enabled ? 'Transfers waiting to be made' : 'Transfers the app would make'}
        </Typography.Text>
      )}
      {plan.heldBack > 0 && (
        <Typography.Text type="warning">
          {money(plan.heldBack)} stays out of the pots, to keep {money(settings.keepInAccount)} in
          the account.
        </Typography.Text>
      )}
      <PlanLines plan={plan} />
    </Flex>
  );
}
