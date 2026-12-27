import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { hasText } from '@budget/core';
import { ScenarioButtons } from './ScenarioButtons.tsx';
import { ScenarioChoice } from './ScenarioChoice.tsx';
import { ForecastLoading } from '#src/components/features/forecast/ForecastReport/ForecastLoading.tsx';
import { Flex } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';

import { Muted } from '#src/components/core/Muted.tsx';
import { ForecastReport } from '#src/components/features/forecast/ForecastReport/ForecastReport.tsx';
import { ScenarioPanel } from './ScenarioPanel/ScenarioPanel.tsx';
import { REAL } from './real-budget.ts';
import { useForecastPage } from './useForecastPage.ts';

export function ForecastPage() {
  const { scenarios, editing, setEditing, wanted, scenario, show, remove } = useForecastPage();
  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Forecast"
        extra={
          <>
            <ScenarioChoice scenarios={scenarios} scenario={scenario} show={show} />
            <ScenarioButtons scenario={scenario} setEditing={setEditing} remove={remove} />
          </>
        }
      />
      {scenarios.error && <LoadFailed what="your scenarios" />}
      {scenario && <Muted>This is the scenario “{scenario.name}”, not your real budget.</Muted>}
      {hasText(wanted) && scenarios.isPending ? (
        <ForecastLoading />
      ) : (
        <ForecastReport scenario={scenario} />
      )}
      <ScenarioPanel
        editing={editing}
        onClose={() => {
          setEditing(null);
        }}
        onSaved={show}
        onDeleted={() => {
          show(REAL);
        }}
      />
    </Flex>
  );
}
