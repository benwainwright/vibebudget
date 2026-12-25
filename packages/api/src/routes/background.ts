import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import { secretsMatch, webhookSecret } from '../auth.ts';
import { type BankJobs, monzoWebhookSchema } from '../bank-jobs.ts';
import { RETRY_MS } from '../bank-watch.ts';
import { logEvent } from '../log.ts';
import type { People, Person } from '../people.ts';
import { type AppDependencies, appAddress, bearer } from './context.ts';

/**
 * The cron jobs and Monzo's webhooks, which come without anyone signed in.
 * The cron jobs go through everyone in turn, and one person's bank failing
 * doesn't stop the rest.
 */
export function backgroundRoutes(deps: AppDependencies, people: People, jobsOf: (person: Person) => Promise<BankJobs>) {
  const { watch } = deps;
  /** Runs a job for each person in turn, and says how each went. */
  const forEveryone = async (name: string, job: (jobs: BankJobs) => Promise<object>) => {
    const reports = [];
    for (const person of await people.list()) {
      try {
        reports.push({ person: person.id, ...(await job(await jobsOf(person))) });
      } catch (error) {
        logEvent('sync', `${name} sync failed`, { person: person.id, error: (error as Error).message });
        reports.push({ person: person.id, error: (error as Error).message });
      }
    }
    return reports;
  };
  return (
    new Hono()
      // Vercel Cron calls these with "Authorization: Bearer $CRON_SECRET".
      .use('/cron/*', async (c, next) => {
        if (!deps.cronSecret || !secretsMatch(bearer(c.req.header('authorization')), deps.cronSecret)) {
          return c.json({ error: 'Forbidden' }, 403);
        }
        return next();
      })

      /**
       * Every minute: syncs what's new for whoever's bank says money has moved.
       * When it hasn't for anyone, on Vercel this isn't reached (see
       * quietMinute), so the database stays asleep.
       */
      .get('/cron/quick-sync', async (c) => {
        const due = watch && (await watch.due());
        const results = [];
        if (due) {
          const everyone = await people.list();
          await watch.keepOnly(everyone.map((person) => person.id));
          for (const person of everyone) {
            const why = due(person.id);
            if (!why) continue;
            try {
              results.push(...(await (await jobsOf(person)).quickSync(watch, why, appAddress(deps, c))));
            } catch (error) {
              logEvent('sync', 'Quick sync failed', { person: person.id, error: (error as Error).message });
              await watch.remember(person.id, null, RETRY_MS);
            }
          }
        }
        return c.json({ results }, 200);
      })

      // Every day: the same for every account, looking back over the last few weeks.
      .get('/cron/sync', async (c) => c.json({ people: await forEveryone('Daily', (jobs) => jobs.dailySync(appAddress(deps, c))) }, 200))

      // At 23:00 and 00:00 UTC, as one of them is midnight in London: moves the new month's money for whoever's is due.
      .get('/cron/midnight', async (c) =>
        c.json({ people: await forEveryone('Midnight', (jobs) => jobs.midnightSync(appAddress(deps, c))) }, 200),
      )

      /**
       * Monzo calls this as each transaction happens, and each time one changes,
       * sending the transaction with it. The secret in the address says whose it is.
       */
      .post(
        '/webhooks/monzo/:secret',
        // Logged before the body is checked, so a message in a shape we don't expect still shows up.
        async (c, next) => {
          logEvent('webhook', 'Monzo called the webhook', { contentType: c.req.header('content-type') ?? null });
          await next();
          if (c.res.status === 400) logEvent('webhook', 'Monzo’s message wasn’t in the shape expected', { body: await c.req.text() });
        },
        zValidator('json', monzoWebhookSchema),
        async (c) => {
          const person = (await people.list()).find(({ id }) => secretsMatch(c.req.param('secret'), webhookSecret(deps.authSecret, id)));
          if (!person) {
            logEvent('webhook', 'Refused: the secret in the address is wrong (AUTH_SECRET may have changed since it was registered)');
            return c.json({ error: 'Forbidden' }, 403);
          }
          const answer = await (await jobsOf(person)).webhook(c.req.valid('json'), appAddress(deps, c));
          return c.json(answer, 'error' in answer ? 500 : 200);
        },
      )
  );
}
