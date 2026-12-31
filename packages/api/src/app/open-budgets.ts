import { AutoBudgeter } from '#src/auto-budget/auto-budgeter.ts';
import { Automation } from '#src/automation/automation.ts';
import { buildBankJobs, type BankJobs } from '#src/bank-jobs/bank-jobs.ts';
import { toIsoDate } from '@budget/core';
import { attempt } from '#src/attempt.ts';
import { createWithData } from '#src/data/with-data.ts';
import type { Person } from '#src/people.ts';
import { PotSync } from '#src/pot-sync/pot-sync.ts';
import type { Repository } from '#src/repository/repository.ts';
import type { AppDependencies } from '#src/routes/context.ts';
import { Warnings } from '#src/warnings/warnings.ts';
import { createWebPushSender } from '#src/warnings/push-sender.ts';
import { answerError } from './answer-error.ts';
import { createBudgetRoutesFor } from './budget-routes.ts';

export interface OpenBudget {
  repository: Repository;
  jobs: BankJobs;
  routes: ReturnType<typeof createBudgetRoutesFor>;
}

interface OpenBudgetInput {
  dependencies: AppDependencies;
  person: Person;
  now: () => Date;
}

async function openBudget({ dependencies, person, now }: OpenBudgetInput): Promise<OpenBudget> {
  const { repository, bank } = await dependencies.openBudget(person);
  const pots = new PotSync({ repository, bank, now });
  const warnings = new Warnings({ repository, now, send: dependencies.sendPush ?? createWebPushSender(dependencies.authSecret) });
  const autoBudgeter = new AutoBudgeter({ repository, pots, now, warnings });
  const context = {
    deps: dependencies,
    person,
    repository,
    withData: createWithData(repository),
    bank,
    readNow: now,
    readToday: () => toIsoDate(now()),
    automation: new Automation(repository),
    pots,
    autoBudgeter,
    warnings,
  };
  const jobs = buildBankJobs(context);
  return { repository, jobs, routes: createBudgetRoutesFor({ ...context, jobs }).onError(answerError) };
}

export function openBudgets(dependencies: AppDependencies, now: () => Date): (person: Person) => Promise<OpenBudget> {
  const opened = new Map<string, { monzoClient: string | null; budget: Promise<OpenBudget> }>();
  return (person) => {
    const known = opened.get(person.id);
    if (known?.monzoClient === person.monzoClient) {
      return known.budget;
    }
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
