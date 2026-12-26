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
      <Switch aria-label={label} checked={isOn} disabled={!isReady} onChange={onChange} />
    </td>
  );
}
