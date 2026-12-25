import { Flex } from 'antd';
import { TextField } from '../../../../components/TextField.tsx';
import { NumberField } from '../../../../components/NumberField/NumberField.tsx';
import { MAX_FORECAST_MONTHS } from '@budget/core';
import type { useScenarioEditor } from './useScenarioEditor.ts';
import type { ScenarioEditorProperties } from './ScenarioEditor.tsx';

type ScenarioNameProperties = Readonly<
  Pick<ReturnType<typeof useScenarioEditor>, 'name' | 'setName' | 'isMissingName' | 'isNarrow' | 'count' | 'setCount'> &
    Pick<ScenarioEditorProperties, 'onChanged'>
>;

const WIDEST_NAME = 360;

export function ScenarioName({ name, setName, isMissingName, isNarrow, count, setCount, onChanged }: ScenarioNameProperties) {
  return (
    <Flex gap={16} align="flex-start" wrap>
      <TextField
        label="Name"
        placeholder="e.g. New job"
        maxLength={100}
        value={name}
        onChange={(next) => {
          setName(next);
          onChanged();
        }}
        error={isMissingName ? 'Give the scenario a name' : undefined}
        style={{ flex: '1 1 240px', maxWidth: isNarrow ? undefined : WIDEST_NAME }}
      />
      {!isNarrow && (
        <NumberField label="Months" value={count} onChange={setCount} min={1} max={MAX_FORECAST_MONTHS + 1} precision={0} width={90} />
      )}
    </Flex>
  );
}
