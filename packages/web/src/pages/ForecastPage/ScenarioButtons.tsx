import { Button } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { ShownScenarioButtons } from './ShownScenarioButtons.tsx';
import type { useForecastPage } from './useForecastPage.ts';

type ScenarioButtonsProperties = Readonly<
  Pick<ReturnType<typeof useForecastPage>, 'scenario' | 'setEditing' | 'remove'>
>;

export function ScenarioButtons({ scenario, setEditing, remove }: ScenarioButtonsProperties) {
  return (
    <>
      {scenario && (
        <ShownScenarioButtons scenario={scenario} setEditing={setEditing} remove={remove} />
      )}
      <Button
        type="primary"
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          setEditing({ scenario: null });
        }}
      >
        Add scenario
      </Button>
    </>
  );
}
