import { Flex } from 'antd';
import { NumberField } from '#src/components/core/NumberField/NumberField.tsx';
import { SelectField } from '#src/components/core/SelectField.tsx';
import { UNITS } from '#src/components/domain/targets/TargetEditor/target-dates.ts';
import type { useTargetForm } from './useTargetForm.ts';

type RepeatFieldsProperties = Readonly<
  Pick<ReturnType<typeof useTargetForm>, 'every' | 'setEvery' | 'unit' | 'setUnit'>
>;

export function RepeatFields({ every, setEvery, unit, setUnit }: RepeatFieldsProperties) {
  return (
    <Flex gap={8}>
      <NumberField
        label="Every"
        value={every}
        onChange={setEvery}
        min={1}
        max={365}
        precision={0}
        style={{ flex: 1 }}
      />
      <SelectField
        label="Unit"
        value={unit}
        onChange={setUnit}
        options={UNITS}
        style={{ flex: 1 }}
      />
    </Flex>
  );
}
