import { type Context, Hono, type MiddlewareHandler } from 'hono';
import { secretsMatch } from '../../auth.ts';
import type { BankJobs } from '../../bank-jobs/index.ts';
import { RETRY_MS, type BankWatch } from '../../bank-watch/index.ts';
import { messageOf } from '../../errors.ts';
import { HttpStatus } from '../../http-status.ts';
import { logEvent } from '../../log.ts';
import type { People, Person } from '../../people.ts';
import { type AppDependencies, appAddress, bearer } from '../context.ts';
import type { JobsOf } from './jobs-of.ts';

/** Vercel Cron calls with "Authorization: Bearer $CRON_SECRET". */
const requireCronSecret =
  (cronSecret: string | undefined): MiddlewareHandler =>
  async (c, next) => {
    if (cronSecret && secretsMatch(bearer(c.req.header('authorization')), cronSecret)) return next();
    return c.json({ error: 'Forbidden' }, HttpStatus.Forbidden);
  };

async function runFor(person: Person, name: string, job: () => Promise<object>) {
  try {
    return { person: person.id, ...(await job()) };
  } catch (error) {
    logEvent('sync', `${name} sync failed`, { person: person.id, error: messageOf(error) });
    return { person: person.id, error: messageOf(error) };
  }
}

/** Runs a job for each person in turn, and says how each went. One person's bank failing doesn't stop the rest. */
async function runForEveryone(people: People, jobsOf: JobsOf, name: string, job: (jobs: BankJobs) => Promise<object>) {
  const reports = [];
  for (const person of await people.list()) {
    reports.push(await runFor(person, name, async () => job(await jobsOf(person))));
  }
  return reports;
}

async function quickSyncFor(person: Person, jobsOf: JobsOf, watch: BankWatch, why: string, address: string) {
  try {
    return await (await jobsOf(person)).quickSync(watch, why, address);
  } catch (error) {
    logEvent('sync', 'Quick sync failed', { person: person.id, error: messageOf(error) });
    await watch.remember(person.id, null, RETRY_MS);
    return [];
  }
}

/** Syncs what's new for whoever's bank says money has moved. */
async function quickSyncDue({ people, watch }: AppDependencies, jobsOf: JobsOf, address: string) {
  const due = watch && (await watch.due());
  if (!due) return [];
  const everyone = await people.list();
  await watch.keepOnly(everyone.map((person) => person.id));
  const results = [];
  for (const person of everyone) {
    const why = due(person.id);
    if (why) results.push(...(await quickSyncFor(person, jobsOf, watch, why, address)));
  }
  return results;
}

/** The cron jobs, which go through everyone in turn. */
export function cronRoutes(deps: AppDependencies, jobsOf: JobsOf) {
  const { people } = deps;
  const address = (c: Context) => appAddress(deps, c);
  return (
    new Hono()
      .use('/cron/*', requireCronSecret(deps.cronSecret))

      /**
       * Every minute. When money hasn't moved for anyone, on Vercel this isn't
       * reached (see quietMinute), so the database stays asleep.
       */
      .get('/cron/quick-sync', async (c) => c.json({ results: await quickSyncDue(deps, jobsOf, address(c)) }, HttpStatus.Ok))

      // Every day: the same for every account, looking back over the last few weeks.
      .get('/cron/sync', async (c) =>
        c.json({ people: await runForEveryone(people, jobsOf, 'Daily', (jobs) => jobs.dailySync(address(c))) }, HttpStatus.Ok),
      )

      // At 23:00 and 00:00 UTC, as one of them is midnight in London: moves the new month's money for whoever's is due.
      .get('/cron/midnight', async (c) =>
        c.json({ people: await runForEveryone(people, jobsOf, 'Midnight', (jobs) => jobs.midnightSync(address(c))) }, HttpStatus.Ok),
      )
  );
}
