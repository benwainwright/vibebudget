import type { PotStatus } from '#src/components/PotSelect/PotSelect.tsx';
import { PlanSummary } from './PlanSummary.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { Link } from 'react-router';
import { PotProblems } from './PotProblems.tsx';
import { PotFields } from './PotFields/PotFields.tsx';
import { KeepOutside } from './KeepOutside.tsx';
import { PotSwitches } from './PotSwitches.tsx';
import { MissingPots } from './MissingPots.tsx';
import { PotMinimums } from './PotMinimums.tsx';
import { SyncButton } from './SyncButton.tsx';
import { PotHistory } from './PotHistory.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

interface PotControlsProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save' | 'syncing' | 'sync'> {
  readonly data: PotStatus;
}

export function PotControls({ save, syncing, sync, data }: Readonly<PotControlsProperties>) {
  const { settings, plan } = data;
  const potName = (id: string) => data.pots.find((pot) => pot.id === id)?.name ?? 'a deleted pot';
  return (
    <>
      <Muted>
        Choose a pot for a group or category on <Link to="/budget">the budget</Link>, and the money available in it is kept in that pot.
        Money you assign to later months is kept in the later pot until the month begins, at midnight on the 1st, or as many days earlier as
        you choose.
      </Muted>
      <PotProblems data={data} settings={settings} />
      <PotFields save={save} data={data} settings={settings} />
      <KeepOutside save={save} settings={settings} />
      <PotSwitches save={save} settings={settings} />
      {plan && plan.missing.length > 0 && <MissingPots count={plan.missing.length} />}
      {plan && <PlanSummary plan={plan} settings={settings} />}
      {plan && plan.pots.length > 0 && <PotMinimums save={save} plan={plan} settings={settings} />}
      {settings.enabled && <SyncButton syncing={syncing} sync={sync} />}
      <PotHistory data={data} potName={potName} />
    </>
  );
}
