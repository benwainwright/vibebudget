import type { PotStatus } from '../../PotSelect/PotSelect.tsx';
import type { PotPlan, PotSettings } from '@budget/core';
import { PlanSummary } from '../PlanSummary/PlanSummary.tsx';
import { Muted } from '../../Muted/Muted.tsx';
import { Link } from 'react-router';
import { PotProblems } from '../PotProblems/PotProblems.tsx';
import { PotFields } from '../PotFields/PotFields.tsx';
import { KeepOutside } from '../KeepOutside/KeepOutside.tsx';
import { PotSwitches } from '../PotSwitches/PotSwitches.tsx';
import { Alert } from 'antd';
import { PotMinimums } from '../PotMinimums/PotMinimums.tsx';
import { SyncButton } from '../SyncButton/SyncButton.tsx';
import { PotHistory } from '../PotHistory/PotHistory.tsx';
import type { usePotsPanel } from '../usePotsPanel.ts';

interface PotControlsProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save' | 'syncing' | 'setSyncing' | 'queryClient'> {
  readonly data: PotStatus;
  readonly settings: PotSettings;
  readonly plan: PotPlan | null;
  readonly potName: (id: string) => string;
}

export function PotControls({ save, syncing, setSyncing, queryClient, data, settings, plan, potName }: Readonly<PotControlsProperties>) {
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
      {plan && plan.missing.length > 0 && (
        <Alert
          type="warning"
          title={`${plan.missing.length === 1 ? 'A pot that is' : `${String(plan.missing.length)} pots that are`} chosen here no longer exist in Monzo. Choose another.`}
        />
      )}
      {plan && <PlanSummary plan={plan} settings={settings} />}
      {plan && plan.pots.length > 0 && <PotMinimums save={save} plan={plan} settings={settings} />}
      <SyncButton syncing={syncing} setSyncing={setSyncing} queryClient={queryClient} settings={settings} />
      <PotHistory data={data} potName={potName} />
    </>
  );
}
