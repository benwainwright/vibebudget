import { EditOutlined } from '@ant-design/icons';
import type { Scenario } from '@budget/core';
import { Button } from 'antd';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { describeScenarioWarning } from './scenario/scenario-warning.ts';
import type { useForecastPage } from './useForecastPage.ts';

interface ShownScenarioButtonsProperties extends Pick<ReturnType<typeof useForecastPage>, 'setEditing' | 'remove'> {
  readonly scenario: Scenario;
}

export function ShownScenarioButtons({ scenario, setEditing, remove }: Readonly<ShownScenarioButtonsProperties>) {
  return (
    <>
      <Button
        icon={<EditOutlined aria-hidden />}
        onClick={() => {
          setEditing({ scenario });
        }}
      >
        Edit scenario
      </Button>
      <DeleteButton
        label={`Delete ${scenario.name}`}
        warning={describeScenarioWarning(scenario)}
        onConfirm={() => {
          remove(scenario);
        }}
      />
    </>
  );
}
