import type { BankJobs } from '../../bank-jobs/bank-jobs.ts';
import type { Person } from '../../people.ts';

export type JobsOf = (person: Person) => Promise<BankJobs>;
