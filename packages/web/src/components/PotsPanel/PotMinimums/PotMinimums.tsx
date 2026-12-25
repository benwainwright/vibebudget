import type { PotPlan, PotSettings } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';
import { MinimumField } from '../MinimumField/MinimumField.tsx';
import type { usePotsPanel } from '../usePotsPanel.ts';

interface PotMinimumsProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly plan: PotPlan;
  readonly settings: PotSettings;
}

export function PotMinimums({ save, plan, settings }: Readonly<PotMinimumsProperties>) {
  return (
    <Flex vertical gap={4} data-testid="pot-minimums">
      <Typography.Text strong>Minimum balances</Typography.Text>
      <Muted>
        Some pots, like savings pots, won’t let you take out everything. Syncs leave at least this much in each. When Monzo refuses a
        withdrawal, the app sets it for you.
      </Muted>
      <Flex gap={12} wrap>
        {plan.pots.map((pot) => (
          <MinimumField key={pot.potId} save={save} pot={pot} settings={settings} />
        ))}
      </Flex>
    </Flex>
  );
}
