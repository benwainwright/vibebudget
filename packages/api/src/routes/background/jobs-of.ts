import type { BankJobs } from '#src/bank-jobs/bank-jobs.ts';
import type { Person } from '#src/people.ts';

export type JobsOf = (person: Person) => Promise<BankJobs>;
