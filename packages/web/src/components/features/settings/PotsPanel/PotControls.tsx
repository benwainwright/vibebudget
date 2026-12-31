import type { PotStatus } from '#src/components/domain/monzo/PotSelect/pot-problem.ts';
import { PlanSummary } from './PlanSummary.tsx';
import { PotProblems } from './PotProblems.tsx';
import { PotFields } from './PotFields/PotFields.tsx';
import { KeepOutside } from './KeepOutside.tsx';
import { MoveMoneySwitch } from './MoveMoneySwitch.tsx';
import { MissingPots } from './MissingPots.tsx';
import { PotMinimums } from './PotMinimums.tsx';
import { SyncButton } from './SyncButton.tsx';
import type { usePotsPanel } from './usePotsPanel.ts';

interface PotControlsProperties extends Pick<ReturnType<typeof usePotsPanel>, 'save' | 'syncing' | 'sync'> {
  readonly data: PotStatus;
}

export function PotControls({ save, syncing, sync, data }: Readonly<PotControlsProperties>) {
  const { settings, plan } = data;
  return (
    <>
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
