import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { LAST_RUN_KEY } from './useAutoBudgetRuns.ts';
import { notifySuccess } from '#src/notify/notify.ts';
import { money } from '#src/lib/format.ts';
import { reportPotSync } from '#src/pot-sync/sync-pots.ts';

export const autoBudgetRequest = () => unwrap(client.budget.auto.$post());

export type AutoBudgetRun = Awaited<ReturnType<typeof autoBudgetRequest>>;

export function reportAutoBudget(run: AutoBudgetRun) {
  if (run.id) {
    localStorage.setItem(LAST_RUN_KEY, run.id);
  }
  if (run.assigned > 0) {
    notifySuccess(`Auto budget assigned ${money(run.assigned)}`);
  } else if (run.freed > 0) {
    notifySuccess(`Auto budget put ${money(run.freed)} back in Ready to Assign`);
  } else {
    notifySuccess(
      run.left > 0 ? 'Every payment and target is already funded' : 'There’s no money to assign',
    );
  }
  reportPotSync(run.pots);
}
