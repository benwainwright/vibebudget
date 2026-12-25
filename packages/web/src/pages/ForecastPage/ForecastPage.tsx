import { useSearchParams } from 'react-router';
import { useScenarios } from '../../queries/use-queries.ts';
import { useState } from 'react';
import type { Scenario } from '@budget/core';
import { Flex, Select, Button, Alert, Spin } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { EditOutlined, PlusOutlined } from '@ant-design/icons';
import { Muted } from '../../components/Muted/Muted.tsx';
import { ForecastReport } from '../../components/ForecastReport/ForecastReport.tsx';
import { ScenarioPanel } from './ScenarioPanel/ScenarioPanel.tsx';

const REAL = '';

export function ForecastPage() {
  const [parameters, setParameters] = useSearchParams();
  const scenarios = useScenarios();
  const [editing, setEditing] = useState<{ scenario: Scenario | null } | null>(null);
  const wanted = parameters.get('scenario');
  const scenario = scenarios.data?.find((each) => each.id === wanted) ?? null;
  const show = (id: string) => {
    const next = new URLSearchParams(parameters);
    if (id === REAL) next.delete('scenario');
    else next.set('scenario', id);
    setParameters(next, { replace: true });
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
