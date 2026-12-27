import { hasText, messageOf } from '@budget/core';
import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { areSecretsEqual } from '#src/auth.ts';
import type { BankJobs } from '#src/bank-jobs/bank-jobs.ts';
import { RETRY_MS } from '#src/bank-watch/timing.ts';
import type { BankWatch } from '#src/bank-watch/bank-watch.ts';
import { HttpStatus } from '#src/http-status.ts';
import { logEvent } from '#src/log.ts';
import type { People, Person } from '#src/people.ts';
import { type AppDependencies, appAddress, bearer } from '#src/routes/context.ts';
import type { JobsOf } from './jobs-of.ts';

const requireCronSecret =
  (cronSecret: string | undefined): MiddlewareHandler =>
  async (request, next) => {
    return hasText(cronSecret) &&
      areSecretsEqual(bearer(request.req.header('authorization')), cronSecret)
      ? next()
      : request.json({ error: 'Forbidden' }, HttpStatus.Forbidden);
  };

async function runFor({
  person,
  name,
  job,
}: {
  person: Person;
  name: string;
  job: () => Promise<object>;
}) {
  try {
    return { person: person.id, ...(await job()) };
  } catch (error) {
    logEvent({
      area: 'sync',
      message: `${name} sync failed`,
      details: { person: person.id, error: messageOf(error) },
    });
    return { person: person.id, error: messageOf(error) };
  }
}

interface RunForEveryoneInput {
  people: People;
  jobsOf: JobsOf;
  name: string;
  job: (jobs: BankJobs) => Promise<object>;
}

async function runForEveryone({ people, jobsOf, name, job }: RunForEveryoneInput) {
  const reports = [];
  const everyone = await people.list();
  for (const person of everyone) {
    reports.push(await runFor({ person, name, job: async () => job(await jobsOf(person)) }));
  }
  return reports;
}

interface QuickSyncForInput {
  person: Person;
  jobsOf: JobsOf;
  watch: BankWatch;
  why: string;
  address: string;
}

async function quickSyncFor({ person, jobsOf, watch, why, address }: QuickSyncForInput) {
  try {
    const jobs = await jobsOf(person);
    return await jobs.quickSync({ watch, why, address });
  } catch (error) {
    logEvent({
      area: 'sync',
      message: 'Quick sync failed',
      details: { person: person.id, error: messageOf(error) },
    });
    await watch.remember({ personId: person.id, seen: null, waitMs: RETRY_MS });
    return [];
  }
}

interface QuickSyncDueInput {
  appDependencies: AppDependencies;
  jobsOf: JobsOf;
  address: string;
}

async function quickSyncDue({
  appDependencies: { people, watch },
  jobsOf,
  address,
}: QuickSyncDueInput) {
  const due = watch && (await watch.due());
  if (!due) {
    return [];
  }
  const everyone = await people.list();
  await watch.keepOnly(everyone.map((person) => person.id));
  const results = [];
  for (const person of everyone) {
    const why = due(person.id);
    if (hasText(why)) {
      results.push(...(await quickSyncFor({ person, jobsOf, watch, why, address })));
    }
  }
  return results;
}

export function cronRoutes(dependencies: AppDependencies, jobsOf: JobsOf) {
  const { people } = dependencies;
  const address = (request: Context) => appAddress(dependencies, request);
  return new Hono()
    .use('/cron/*', requireCronSecret(dependencies.cronSecret))

    .get('/cron/quick-sync', async (request) =>
      request.json(
        {
          results: await quickSyncDue({
            appDependencies: dependencies,
            jobsOf,
            address: address(request),
          }),
        },
        HttpStatus.Ok,
      ),
    )

    .get('/cron/sync', async (request) =>
      request.json(
        {
          people: await runForEveryone({
            people,
            jobsOf,
            name: 'Daily',
            job: (jobs) => jobs.dailySync(address(request)),
          }),
        },
        HttpStatus.Ok,
      ),
    )

    .get('/cron/midnight', async (request) =>
      request.json(
        {
          people: await runForEveryone({
            people,
            jobsOf,
            name: 'Midnight',
            job: (jobs) => jobs.midnightSync(address(request)),
          }),
        },
        HttpStatus.Ok,
      ),
    );
}
