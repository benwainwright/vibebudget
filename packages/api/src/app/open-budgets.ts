import { AutoBudgeter } from '../auto-budget/index.ts';
import { Automation } from '../automation/index.ts';
import { bankJobs, type BankJobs } from '../bank-jobs/index.ts';
import type { Person } from '../people.ts';
import { PotSync } from '../pot-sync/index.ts';
import type { Repository } from '../repository/index.ts';
import type { AppDependencies } from '../routes/context.ts';
import { Warnings, webPushSender } from '../warnings/index.ts';
import { answerError } from './answer-error.ts';
import { budgetRoutesFor } from './budget-routes.ts';

export interface OpenBudget {
  repository: Repository;
  jobs: BankJobs;
  routes: ReturnType<typeof budgetRoutesFor>;
}

async function openBudget(deps: AppDependencies, person: Person, now: () => Date): Promise<OpenBudget> {
  const { repository, bank } = await deps.openBudget(person);
  const pots = new PotSync(repository, bank, now);
  const warnings = new Warnings(repository, now, deps.sendPush ?? webPushSender(deps.authSecret));
  const autoBudgeter = new AutoBudgeter(repository, pots, now, warnings);
  const context = { deps, person, repository, bank, now, automation: new Automation(repository), pots, autoBudgeter, warnings };
  const jobs = bankJobs(context);
  return { repository, jobs, routes: budgetRoutesFor({ ...context, jobs }).onError(answerError) };
}

/** Opens people's budgets as they're needed, and keeps each open until its owner's Monzo client changes. */
export function openBudgets(deps: AppDependencies, now: () => Date): (person: Person) => Promise<OpenBudget> {
  const opened = new Map<string, { monzoClient: string | null; budget: Promise<OpenBudget> }>();
  return (person) => {
    const known = opened.get(person.id);
    if (known?.monzoClient === person.monzoClient) return known.budget;
    const budget = openBudget(deps, person, now);
    opened.set(person.id, { monzoClient: person.monzoClient, budget });
    // One that couldn't be opened is tried again with the next request.
    budget.catch(() => opened.delete(person.id));
    return budget;
  };
}
