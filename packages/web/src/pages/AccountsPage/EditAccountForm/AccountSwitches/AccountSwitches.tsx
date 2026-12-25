import { SwitchField } from '../../../../components/SwitchField/SwitchField.tsx';
import type { useEditAccountForm } from '../useEditAccountForm.ts';

type AccountSwitchesProperties = Readonly<Pick<ReturnType<typeof useEditAccountForm>, 'onBudget' | 'setOnBudget' | 'closed' | 'setClosed'>>;

export function AccountSwitches({ onBudget, setOnBudget, closed, setClosed }: AccountSwitchesProperties) {
  return (
    <>
      <SwitchField
        label="Include in budget"
        description="Turn off for tracking accounts such as pensions or investments. Its money then leaves Ready to Assign."
        checked={onBudget}
        onChange={setOnBudget}
      />
      <SwitchField
        label="Closed"
        description="A closed account stops syncing and leaves the sidebar. Its transactions stay."
        checked={closed}
        onChange={setClosed}
      />
    </>
  );
}
