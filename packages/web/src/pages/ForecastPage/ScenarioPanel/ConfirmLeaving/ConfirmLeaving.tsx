import { ConfirmPanel } from '../../../../components/ConfirmPanel/ConfirmPanel.tsx';
import type { useScenarioPanel } from '../useScenarioPanel.ts';

type ConfirmLeavingProperties = Readonly<Pick<ReturnType<typeof useScenarioPanel>, 'leaving' | 'close' | 'setLeaving'>>;

export function ConfirmLeaving({ leaving, close, setLeaving }: ConfirmLeavingProperties) {
  return (
    <ConfirmPanel
      open={leaving}
      title="Leave without saving?"
      confirmText="Leave"
      cancelText="Keep editing"
      danger
      onConfirm={close}
      onClose={() => {
        setLeaving(false);
      }}
    >
      The changes you’ve made to this scenario will be lost.
    </ConfirmPanel>
  );
}
