import type { PotStatus } from '#src/components/domain/monzo/PotSelect/PotSelect.tsx';
import { PlanSummary } from './PlanSummary.tsx';
import { HowThisWorks } from '#src/components/core/HowThisWorks/HowThisWorks.tsx';
import { Link } from 'react-router';
import { PotProblems } from './PotProblems.tsx';
import { PotFields } from './PotFields/PotFields.tsx';
import { KeepOutside } from './KeepOutside.tsx';
import { MoveMoneySwitch } from './MoveMoneySwitch.tsx';
import { MissingPots } from './MissingPots.tsx';
import { PotMinimums } from './PotMinimums.tsx';
import { SyncButton } from './SyncButton.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

interface PotControlsProperties extends Pick<
  ReturnType<typeof usePotsPanel>,
  'save' | 'syncing' | 'sync'
> {
  readonly data: PotStatus;
}

export function PotControls({ save, syncing, sync, data }: Readonly<PotControlsProperties>) {
  const { settings, plan } = data;
  return (
    <>
      <HowThisWorks>
        Choose a pot for a group or category on <Link to="/budget">the budget</Link>, and the money
        available in it is kept in that pot. Money you assign to later months is kept in the later
        pot until the month begins, at midnight on the 1st, or as many days earlier as you choose.
        Before money moves you’re shown what will, so you can stop it. When you pay from the wrong
        place, the money is paid back from the category’s pot straight away. Nothing moves while any
        category is overspent.
      </HowThisWorks>
      <PotProblems data={data} settings={settings} />
      <PotFields save={save} data={data} settings={settings} />
      <KeepOutside save={save} settings={settings} />
      <MoveMoneySwitch save={save} settings={settings} />
      {plan && plan.missing.length > 0 && <MissingPots count={plan.missing.length} />}
      {plan && plan.pots.length > 0 && <PotMinimums save={save} plan={plan} settings={settings} />}
      {settings.enabled && <SyncButton syncing={syncing} sync={sync} />}
      {plan && <PlanSummary plan={plan} settings={settings} />}
    </>
  );
}
