import type { AppContext } from '../routes/context.ts';

/** What the background jobs work with: one person's budget, bank and the services built from them. */
export type JobContext = Omit<AppContext, 'jobs' | 'automation'>;
