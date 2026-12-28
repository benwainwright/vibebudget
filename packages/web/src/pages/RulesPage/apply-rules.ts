import type { QueryClient } from '@tanstack/react-query';
import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notices, notifyError } from '#src/notify/notify.ts';
import { reportApplied } from './report-applied.ts';
import { schedulePotSync } from '#src/pot-sync/schedule-pot-sync.ts';
import { IMPORTED_DATA } from '#src/queries/imported-data.ts';
import { parseRuleStatement } from '@budget/core';

const APPLYING = 'applying-rules';

interface Recategorising {
  recategorise?: boolean;
  ruleId?: string;
}

async function askToApply({ recategorise = false, ruleId = '' }: Recategorising) {
  try {
    const applied = await unwrap(client.rules.apply.$post());
    const { recategorised } = recategorise
      ? await unwrap(client.rules[':id'].recategorise.$post({ param: { id: ruleId } }))
      : { recategorised: 0 };
    return { ...applied, recategorised };
  } finally {
    notices.hide(APPLYING);
  }
}

export async function applyRules({ queryClient, ...recategorising }: Recategorising & { queryClient: QueryClient }) {
  try {
    reportApplied(await askToApply(recategorising));
  } catch (error) {
    notifyError(error);
  } finally {
    schedulePotSync(queryClient);
    await Promise.all(IMPORTED_DATA.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
  }
}

export async function applyRulesWithNotice(queryClient: QueryClient) {
  notices.show({ key: APPLYING, title: 'Applying your rules…' });
  await applyRules({ queryClient });
}

export function isSettingCategory(statement: string): boolean {
  const parsed = parseRuleStatement(statement);
  return parsed.ok && (parsed.statement.set.category !== undefined || parsed.statement.set.transfer !== undefined);
}
