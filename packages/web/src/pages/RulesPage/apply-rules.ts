import type { QueryClient } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifySuccess, notifyError } from '#src/notify/notify.ts';
import { schedulePotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { IMPORTED_DATA } from '#src/queries/imported-data.ts';
import { parseRuleStatement } from '@budget/core';

interface ApplyRulesInput {
  queryClient: QueryClient;
  recategorise?: boolean;
  ruleId?: string;
}

export async function applyRules({ queryClient, recategorise = false, ruleId = '' }: ApplyRulesInput) {
  try {
    const { categorised, linked, renamed, memos } = await unwrap(client.rules.apply.$post());
    const { recategorised } = recategorise
      ? await unwrap(client.rules[':id'].recategorise.$post({ param: { id: ruleId } }))
      : { recategorised: 0 };
    notifySuccess(
      `Categorised ${String(categorised)} transaction${categorised === 1 ? '' : 's'}` +
        (recategorised > 0 ? `, changed the category of ${String(recategorised)}` : '') +
        (renamed > 0 ? `, renamed ${String(renamed)}` : '') +
        (memos > 0 ? `, set the memo of ${String(memos)}` : '') +
        (linked > 0 ? ` and linked ${String(linked)} to recurring transactions` : ''),
    );
  } catch (error) {
    notifyError(error as Error);
  } finally {
    schedulePotSync(queryClient);
    await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  }
}

export function isSettingCategory(statement: string): boolean {
  const parsed = parseRuleStatement(statement);
  return parsed.ok && (parsed.statement.set.category !== undefined || parsed.statement.set.transfer !== undefined);
}
