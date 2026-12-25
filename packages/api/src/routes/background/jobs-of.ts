import type { BankJobs } from '../../bank-jobs/index.ts';
import type { Person } from '../../people.ts';

/** Finds the jobs for someone's bank. */
export type JobsOf = (person: Person) => Promise<BankJobs>;
