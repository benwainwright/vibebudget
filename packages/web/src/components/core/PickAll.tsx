import { Checkbox } from 'antd';

interface PickAllProperties {
  readonly shown: readonly string[];
  readonly picked: readonly string[];
  readonly pick: (ids: readonly string[], isOn: boolean) => void;
}

export function PickAll({ shown, picked, pick }: PickAllProperties) {
  const isAllPicked = shown.length > 0 && shown.every((id) => picked.includes(id));
  return (
    <Checkbox
      aria-label="Choose all shown"
      checked={isAllPicked}
      indeterminate={picked.length > 0 && !isAllPicked}
      disabled={shown.length === 0}
      onChange={(event) => {
        pick(shown, event.target.checked);
      }}
    />
  );
}
