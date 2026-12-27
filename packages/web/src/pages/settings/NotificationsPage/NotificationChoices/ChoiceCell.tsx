import { UnknownSwitch } from '#src/components/core/UnknownSwitch.tsx';
import { Switch } from 'antd';

interface ChoiceCellProperties {
  readonly label: string;
  readonly isOn: boolean;
  readonly isReady: boolean;
  readonly onChange: (isOn: boolean) => void;
}

export function ChoiceCell({ label, isOn, isReady, onChange }: ChoiceCellProperties) {
  return (
    <td>
      {isReady ? (
        <Switch aria-label={label} checked={isOn} onChange={onChange} />
      ) : (
        <UnknownSwitch />
      )}
    </td>
  );
}
