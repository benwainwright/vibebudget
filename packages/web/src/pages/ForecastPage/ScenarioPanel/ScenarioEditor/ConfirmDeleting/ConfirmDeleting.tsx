import { ConfirmPanel } from '../../../../../components/ConfirmPanel/ConfirmPanel.tsx';
import type { useScenarioEditor } from '../useScenarioEditor.ts';
import type { Scenario } from '@budget/core';

interface ConfirmDeletingProperties extends Pick<ReturnType<typeof useScenarioEditor>, 'deleting' | 'remove' | 'setDeleting'> {
  readonly scenario: Scenario;
}

export function ConfirmDeleting({ deleting, remove, setDeleting, scenario }: Readonly<ConfirmDeletingProperties>) {
  return (
    <ConfirmPanel
      open={deleting}
      title={`Delete “${scenario.name}”?`}
      confirmText="Delete"
      cancelText="Keep"
      danger
      onConfirm={() => {
        remove.mutate(scenario.id);
      }}
      onClose={() => {
        setDeleting(false);
      }}
    >
      Your real budget stays as it is.
    </ConfirmPanel>
  );
}
