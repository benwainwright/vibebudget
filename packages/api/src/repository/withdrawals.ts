import { type AccountType, getMonthOf } from '@budget/core';
import { and, eq, gt, gte, isNull, or } from 'drizzle-orm';
import * as schema from '#src/db/schema.ts';
import type { Database } from '#src/db/client.ts';
import { BadRequestError } from '#src/errors.ts';
import type { Repository } from './repository.ts';

interface WithdrawalsChoice {
  type: AccountType;
  withdrawalsFrom: string | null;
}

interface WithdrawalsChange {
  accountId: string;
  withdrawalsFrom: string | null;
  today: string;
}

export class WithdrawalsStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async requireSuitable({ type, withdrawalsFrom }: WithdrawalsChoice): Promise<void> {
    if (type !== 'cash' && withdrawalsFrom !== null) {
      throw new BadRequestError('Only a cash account can take withdrawals from a category');
    }
    await this.repository.categories.requireCategory(withdrawalsFrom, false);
  }

  public async takeFrom({ accountId, withdrawalsFrom, today }: WithdrawalsChange): Promise<void> {
    const { withdrawalCategories } = schema;
    const { fromMonth, untilMonth } = withdrawalCategories;
    const month = getMonthOf(today);
    const ofAccount = eq(withdrawalCategories.accountId, accountId);
    const stillGoing = or(isNull(untilMonth), gt(untilMonth, month));
    await this.database.transaction(async (tx) => {
      await tx.delete(withdrawalCategories).where(and(ofAccount, gte(fromMonth, month)));
      await tx.update(withdrawalCategories).set({ untilMonth: month }).where(and(ofAccount, stillGoing));
      if (withdrawalsFrom !== null) {
        await tx.insert(withdrawalCategories).values({ accountId, fromMonth: month, categoryId: withdrawalsFrom });
      }
    });
  }
}
