import type { AppContext } from '#src/routes/context.ts';

export type JobContext = Omit<AppContext, 'jobs' | 'automation'>;
