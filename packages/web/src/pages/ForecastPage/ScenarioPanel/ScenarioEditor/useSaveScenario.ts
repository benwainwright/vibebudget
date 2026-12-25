import type { Scenario, ScenarioInput } from '@budget/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { client } from '../../../../api/client.ts';
import { unwrap } from '../../../../api/unwrap.ts';
import { notifyError, notifySuccess } from '../../../../notify/notify.ts';
import { queries } from '../../../../queries/queries.ts';
import type { EditorProperties } from './types.ts';

export function useSaveScenario({ scenario, onSaved }: Pick<EditorProperties, 'scenario' | 'onSaved'>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (json: ScenarioInput) =>
      scenario ? unwrap(client.scenarios[':id'].$put({ param: { id: scenario.id }, json })) : unwrap(client.scenarios.$post({ json })),
    onSuccess: (saved) => {
      queryClient.setQueryData(queries.scenarios().queryKey, (list: Scenario[] = []) => [
        ...list.filter((each) => each.id !== saved.id),
        saved,
      ]);
      void queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      void queryClient.invalidateQueries({ queryKey: ['reports', 'forecast'] });
      notifySuccess(`Saved “${saved.name}”`);
      onSaved(saved.id);
    },
    onError: notifyError,
  });
}
