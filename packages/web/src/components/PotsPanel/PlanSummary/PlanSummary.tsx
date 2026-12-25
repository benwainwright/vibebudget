import type { PotPlan, PotSettings } from '@budget/core';
import { Flex, Typography } from 'antd';
import { money } from '../../../lib/format.ts';
import { PlanLines } from '../PlanLines/PlanLines.tsx';

interface PlanSummaryProperties {
  readonly plan: PotPlan;
  readonly settings: PotSettings;
}

export function PlanSummary({ plan, settings }: PlanSummaryProperties) {
  return (
    <Flex vertical gap={4} data-testid="pot-plan">
      <Typography.Text strong>
        {plan.transfers.length === 0
          ? 'Your pots match your budget.'
          : settings.enabled
            ? 'Transfers waiting to be made'
            : 'Transfers the app would make'}
      </Typography.Text>
      {plan.heldBack > 0 && (
        <Typography.Text type="warning">
          {money(plan.heldBack)} stays out of the pots, to keep {money(settings.keepInAccount)} in the account.
        </Typography.Text>
      )}
      <PlanLines plan={plan} />
    </Flex>
  );
}
