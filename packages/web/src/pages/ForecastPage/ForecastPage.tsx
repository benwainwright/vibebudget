import { ScenarioButtons } from './ScenarioButtons/ScenarioButtons.tsx';
import { ScenarioChoice } from './ScenarioChoice/ScenarioChoice.tsx';
import { Loading } from '../../components/Loading/Loading.tsx';
import { Flex, Alert } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';

import { Muted } from '../../components/Muted/Muted.tsx';
import { ForecastReport } from '../../components/ForecastReport/ForecastReport.tsx';
import { ScenarioPanel } from './ScenarioPanel/ScenarioPanel.tsx';
import { useForecastPage } from './useForecastPage.ts';

export const REAL = '';

export function ForecastPage() {
  const { scenarios, editing, setEditing, wanted, scenario, show } = useForecastPage();
  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Forecast"
        extra={
          <>
            <ScenarioChoice scenarios={scenarios} scenario={scenario} show={show} />
            <ScenarioButtons scenario={scenario} setEditing={setEditing} />
          </>
        }
      />
      {scenarios.error && <Alert type="error" title={`Scenarios couldn’t be read: ${scenarios.error.message}`} />}
      {scenario && <Muted>This is the scenario “{scenario.name}”, not your real budget.</Muted>}
      {wanted && scenarios.isPending ? <Loading /> : <ForecastReport scenario={scenario} />}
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
