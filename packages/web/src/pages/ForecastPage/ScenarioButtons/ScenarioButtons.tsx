import { Button } from 'antd';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import type { useForecastPage } from '../useForecastPage.ts';

type ScenarioButtonsProperties = Readonly<Pick<ReturnType<typeof useForecastPage>, 'scenario' | 'setEditing'>>;

export function ScenarioButtons({ scenario, setEditing }: ScenarioButtonsProperties) {
  return (
    <>
      {scenario && (
        <Button
          icon={<EditOutlined aria-hidden />}
          onClick={() => {
            setEditing({ scenario });
          }}
        >
          Edit scenario
        </Button>
      )}
      <Button
        icon={<PlusOutlined aria-hidden />}
        onClick={() => {
          setEditing({ scenario: null });
        }}
      >
        Create scenario
      </Button>
    </>
  );
}
