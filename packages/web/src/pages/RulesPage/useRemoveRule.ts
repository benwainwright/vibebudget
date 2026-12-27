import type { Rule } from '@budget/core';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { updateList } from '#src/cache/lists.ts';
import { temporaryId } from '#src/cache/temporary-id.ts';
import { notifyUndoable } from '#src/notify/notify.ts';
import { sentOnce } from '#src/offline/sent-once.ts';
import { queries } from '#src/queries/queries.ts';
import { useOptimistic } from '#src/queries/useOptimistic.ts';

const RULES = ['rules'];

const updateRules = (queryClient: QueryClient, change: (rules: Rule[]) => Rule[]) => {
  updateList<Rule>({ queryClient, queryKey: RULES, change });
};

interface PutBack {
  readonly rule: Rule;
  readonly order: readonly string[];
}

const useRestoreRule = () =>
  useOptimistic({
    mutationFn: async ({ rule: { id, sortOrder: _place, ...fields }, order }: PutBack) => {
      const saved = await unwrap(client.rules.$post({ json: fields }, sentOnce()));
      const ids = order.map((each) => (each === id ? saved.id : each));
      return unwrap(client.rules.order.$put({ json: { ids } }, sentOnce()));
    },
    kept: ({ rule }) => ({ label: `Put back the rule ${rule.name}` }),
    affects: [RULES],
    update: (queryClient, { rule, order }) => {
      updateRules(queryClient, (rules) =>
        rules.toSpliced(order.indexOf(rule.id), 0, { ...rule, id: temporaryId() }),
      );
    },
  });

export function useRemoveRule() {
  const queryClient = useQueryClient();
  const restore = useRestoreRule();
  const remove = useOptimistic({
    mutationFn: ({ id }: Rule) =>
      unwrap(client.rules[':id'].$delete({ param: { id } }, sentOnce())),
    kept: ({ name }) => ({ label: `Delete the rule ${name}` }),
    affects: [RULES],
    update: (cache, { id }) => {
      updateRules(cache, (rules) => rules.filter((rule) => rule.id !== id));
    },
  });
  return (rule: Rule) => {
    const order = (queryClient.getQueryData(queries.rules().queryKey) ?? []).map(({ id }) => id);
    remove.mutate(rule);
    notifyUndoable(`Deleted ${rule.name}`, () => {
      restore.mutate({ rule, order });
    });
  };
}
