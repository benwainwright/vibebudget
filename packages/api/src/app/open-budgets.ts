import { AutoBudgeter } from '../auto-budget/index.ts';
import { Automation } from '../automation/index.ts';
import { bankJobs, type BankJobs } from '../bank-jobs/index.ts';
import { toIsoDate } from '@budget/core';
import { attempt } from '../attempt.ts';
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

interface OpenBudgetInput {
  dependencies: AppDependencies;
  person: Person;
  now: () => Date;
}

async function openBudget({ dependencies, person, now }: OpenBudgetInput): Promise<OpenBudget> {
  const { repository, bank } = await dependencies.openBudget(person);
  const pots = new PotSync({ repository, bank, now });
  const warnings = new Warnings({ repository, now, send: dependencies.sendPush ?? webPushSender(dependencies.authSecret) });
  const autoBudgeter = new AutoBudgeter({ repository, pots, now, warnings });
  const context = {
    deps: dependencies,
    person,
    repository,
    bank,
    now,
    today: () => toIsoDate(now()),
    automation: new Automation(repository),
    pots,
    autoBudgeter,
    warnings,
  };
  const jobs = bankJobs(context);
  return { repository, jobs, routes: budgetRoutesFor({ ...context, jobs }).onError(answerError) };
}

export function openBudgets(dependencies: AppDependencies, now: () => Date): (person: Person) => Promise<OpenBudget> {
  const opened = new Map<string, { monzoClient: string | null; budget: Promise<OpenBudget> }>();
  return (person) => {
    const known = opened.get(person.id);
    if (known?.monzoClient === person.monzoClient) return known.budget;
    const budget = attempt(
      () => openBudget({ dependencies, person, now }),
      (error) => {
        opened.delete(person.id);
        throw error;
      },
    );
    opened.set(person.id, { monzoClient: person.monzoClient, budget });
    return budget;
  };
}
