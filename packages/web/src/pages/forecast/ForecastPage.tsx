import type { Scenario } from '@budget/core';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Select, Spin } from 'antd';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { ForecastReport } from '../../components/ForecastReport.tsx';
import { useScenarios } from '../../queries.ts';
import { Muted, PageHeader } from '../../ui.tsx';
import { ScenarioPanel } from './ScenarioPanel.tsx';

/** What the list calls the budget as it is, among the scenarios. */
const REAL = '';

/** The forecast, of the budget as it is or of a scenario laid over it. */
export function ForecastPage() {
  const [params, setParams] = useSearchParams();
  const scenarios = useScenarios();
  const [editing, setEditing] = useState<{ scenario: Scenario | null } | null>(null);
  const wanted = params.get('scenario');
  const scenario = scenarios.data?.find((each) => each.id === wanted) ?? null;
  const show = (id: string) => {
    const next = new URLSearchParams(params);
    if (id === REAL) next.delete('scenario');
    else next.set('scenario', id);
    setParams(next, { replace: true });
  };
  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Forecast"
        extra={
          <>
            {(scenarios.data?.length ?? 0) > 0 && (
              <Select
                aria-label="Forecast of"
                value={scenario?.id ?? REAL}
                onChange={show}
                options={[
                  { value: REAL, label: 'Your budget' },
                  { label: 'Scenarios', options: scenarios.data?.map(({ id, name }) => ({ value: id, label: name })) },
                ]}
                popupMatchSelectWidth={false}
                style={{ minWidth: 180, maxWidth: 280 }}
              />
            )}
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
        }
      />
      {scenarios.error && <Alert type="error" title={`Scenarios couldn’t be read: ${scenarios.error.message}`} />}
      {scenario && <Muted>This is the scenario “{scenario.name}”, not your real budget.</Muted>}
      {/* Until the scenario asked for is known, the budget's own forecast would be mistaken for it. */}
      {wanted && scenarios.isPending ? (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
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
