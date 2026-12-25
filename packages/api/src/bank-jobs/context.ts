import type { AppContext } from '../routes/context.ts';

export type JobContext = Omit<AppContext, 'jobs' | 'automation'>;
