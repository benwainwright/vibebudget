import { accountQueries } from './account-queries.ts';
import { budgetQueries } from './budget-queries.ts';
import { transactionQueries } from './transaction-queries.ts';
import { scheduleQueries } from './schedule-queries.ts';
import { notificationQueries } from './notification-queries.ts';
import { potQueries } from './pot-queries.ts';
import { reportQueries } from './report-queries.ts';
import { reviewQueries } from './review-queries.ts';

export const queries = {
  ...reviewQueries,
  ...accountQueries,
  ...budgetQueries,
  ...transactionQueries,
  ...scheduleQueries,
  ...potQueries,
  ...notificationQueries,
  ...reportQueries,
};
