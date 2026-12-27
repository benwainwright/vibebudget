import { ChoiceList } from '#src/components/core/ChoiceList/ChoiceList.tsx';
import { REAL } from './real-budget.ts';
import type { useForecastPage } from './useForecastPage.ts';

type ScenarioChoiceProperties = Readonly<
  Pick<ReturnType<typeof useForecastPage>, 'scenarios' | 'scenario' | 'show'>
>;

export function ScenarioChoice({ scenarios, scenario, show }: ScenarioChoiceProperties) {
  return (
    (scenarios.data?.length ?? 0) > 0 && (
      <ChoiceList
        aria-label="Forecast of"
        value={scenario?.id ?? REAL}
        onChange={show}
        options={[
          { value: REAL, label: 'Your budget' },
          {
            label: 'Scenarios',
            options: scenarios.data?.map(({ id, name }) => ({ value: id, label: name })),
          },
        ]}
        popupMatchSelectWidth={false}
        style={{ minWidth: 180, maxWidth: 280 }}
      />
    )
  );
}
