import type { BankJobs } from '../../bank-jobs/index.ts';
import type { Person } from '../../people.ts';

export type JobsOf = (person: Person) => Promise<BankJobs>;
