import { Subtitle } from '#src/components/core/Subtitle.tsx';
import type { PotPlan, PotSettings } from '@budget/core';
import { Flex } from 'antd';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { SavedNote } from '#src/components/core/SavedNote/SavedNote.tsx';
import { buildSavingOf } from '#src/components/core/SavedNote/saving.ts';
import { MinimumField } from './MinimumField.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

interface PotMinimumsProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save'> {
  readonly plan: PotPlan;
  readonly settings: PotSettings;
}

export function PotMinimums({ save, plan, settings }: Readonly<PotMinimumsProperties>) {
  return (
    <Flex vertical gap={4} data-testid="pot-minimums">
      <Flex gap={8}>
        <Subtitle isUnderPage>Minimum balances</Subtitle>
        <SavedNote saving={buildSavingOf(save, 'potMinimums')} />
      </Flex>
      <HowThisWorks>
        Some pots, like savings pots, won’t let you take out everything. Syncs leave at least this much in each. When Monzo refuses a
        withdrawal, the app sets it for you.
      </HowThisWorks>
      <Flex gap={12} wrap>
        {plan.pots.map((pot) => (
          <MinimumField key={pot.potId} save={save} pot={pot} settings={settings} />
        ))}
      </Flex>
    </Flex>
  );
}
