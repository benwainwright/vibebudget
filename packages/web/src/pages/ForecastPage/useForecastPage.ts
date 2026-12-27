import { useSearchParams } from 'react-router';
import { useScenarios } from '#src/queries/use-queries.ts';
import { useState } from 'react';
import { type Scenario } from '@budget/core';
import { useRemoveScenario } from './ScenarioPanel/ScenarioEditor/useRemoveScenario.ts';
import { REAL } from './real-budget.ts';

export function useForecastPage() {
  const [parameters, setParameters] = useSearchParams();
  const scenarios = useScenarios();
  const [editing, setEditing] = useState<{ scenario: Scenario | null } | null>(null);
  const wanted = parameters.get('scenario');
  const scenario = scenarios.data?.find((each) => each.id === wanted) ?? null;
  const show = (id: string) => {
    const next = new URLSearchParams(parameters);
    if (id === REAL) {
      next.delete('scenario');
    } else {
      next.set('scenario', id);
    }
    setParameters(next, { replace: true });
  };
  const remove = useRemoveScenario(() => {
    show(REAL);
  });
  return { scenarios, editing, setEditing, wanted, scenario, show, remove };
}
