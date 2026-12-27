import { ENTER_NAME } from '#src/lib/problem-texts.ts';
import { Flex } from 'antd';
import { TextField } from '#src/components/core/TextField.tsx';
import { NumberField } from '#src/components/core/NumberField/NumberField.tsx';
import { MAX_FORECAST_MONTHS } from '@budget/core';
import type { useScenarioEditor } from './useScenarioEditor.ts';

type ScenarioNameProperties = Readonly<
  Pick<ReturnType<typeof useScenarioEditor>, 'name' | 'setName' | 'isMissingName' | 'isNarrow' | 'count' | 'setCount'>
>;

const WIDEST_NAME = 360;

export function ScenarioName({ name, setName, isMissingName, isNarrow, count, setCount }: ScenarioNameProperties) {
  return (
    <Flex gap={16} align="flex-start" wrap>
      <TextField
        label="Name"
        placeholder="e.g. New job"
        maxLength={100}
        value={name}
        onChange={setName}
        error={isMissingName ? ENTER_NAME : undefined}
        style={{ flex: '1 1 240px', maxWidth: isNarrow ? undefined : WIDEST_NAME }}
      />
      {!isNarrow && (
        <NumberField label="Months" value={count} onChange={setCount} min={1} max={MAX_FORECAST_MONTHS + 1} precision={0} width={90} />
      )}
    </Flex>
  );
}
