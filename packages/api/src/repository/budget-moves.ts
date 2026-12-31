import {
  INCOME_CATEGORY_ID,
  computeBudget,
  formatMoney,
  computeGivenUpAfterAdding,
  computeGivenUpAfterTaking,
  listLinesOf,
  getMonthOf,
  type Assignment,
  type BudgetCategoryLine,
  type BudgetMonth,
  type BudgetMoveKind,
  type IsoDate,
  type Minor,
  type Month,
  type moveMoneySchema,
} from '@budget/core';
import type { z } from 'zod';
import { createMonthReader } from '#src/budget-month/month-reader.ts';
import { BadRequestError, ChangedElsewhereError } from '#src/errors.ts';
import type { Repository } from './repository.ts';

type MoneyMove = z.infer<typeof moveMoneySchema>;

interface MonthChange {
  month: Month;
  today: IsoDate;
  now: Date;
}

interface AssigningInput extends Omit<MonthChange, 'today'> {
  categoryId: string;
  amount: Minor;
  was: Minor | undefined;
}

interface MovingInput extends MonthChange {
  move: MoneyMove;
}

interface ResetInput extends MonthChange {
  categoryIds?: readonly string[] | undefined;
}

interface TakeBackInput extends MonthChange {
  how: BudgetMoveKind;
  taken: readonly { line: BudgetCategoryLine; amount: Minor }[];
}

function requireAsSeen({ before, was = before, amount }: { before: Minor; was: Minor | undefined; amount: Minor }): void {
  if (before !== was && before !== amount) {
    throw new ChangedElsewhereError(`It was changed to ${formatMoney({ amount: before })} in the meantime`);
  }
}

const findLinesToReset = (budget: BudgetMonth, categoryIds: ResetInput['categoryIds']): BudgetCategoryLine[] =>
  listLinesOf(budget).filter((line) => categoryIds?.includes(line.id) ?? true);

function findSourceOfMove(budget: BudgetMonth, categoryId: string): { name: string; available: Minor } | undefined {
  return categoryId === INCOME_CATEGORY_ID
    ? { name: 'Ready to Assign', available: budget.readyToAssign }
    : listLinesOf(budget).find((line) => line.id === categoryId);
}

function requireEnough(budget: BudgetMonth, { fromCategoryId, amount }: MoneyMove): void {
  const source = findSourceOfMove(budget, fromCategoryId);
  if (!source || amount <= source.available) {
    return;
  }
  throw new BadRequestError(`${source.name} only has ${formatMoney({ amount: Math.max(source.available, 0) })} to move`);
}

function computeGivenUpAfterMove(line: BudgetCategoryLine, { fromCategoryId, toCategoryId, amount }: MoneyMove): Minor {
  if (line.id === fromCategoryId) {
    return computeGivenUpAfterTaking(line, amount);
  }
  return computeGivenUpAfterAdding(line, line.id === toCategoryId ? amount : 0);
}

export class BudgetMovesStore {
  public constructor(private readonly repository: Repository) {}

  public async assignAmount(input: AssigningInput): Promise<Assignment> {
    return this.repository.runAtOnce(({ budgetMoves }) => budgetMoves.recordAssigned(input));
  }

  public async moveMoney(input: MovingInput): Promise<void> {
    await this.repository.runAtOnce(({ budgetMoves }) => budgetMoves.moveBetween(input));
  }

  public async resetAssigned(input: MonthChange): Promise<void> {
    await this.repository.runAtOnce(async ({ budgetMoves, targets }) => {
      await budgetMoves.clearAssigned(input);
      await targets.clearGivenUp(input.month);
    });
  }

  public async resetAvailable(input: ResetInput): Promise<void> {
    await this.repository.runAtOnce(({ budgetMoves }) => budgetMoves.takeBackAvailable(input));
  }

  public async resetOnwards(input: MonthChange): Promise<void> {
    await this.repository.runAtOnce(async ({ budgetMoves }) => {
      await budgetMoves.clearAssignedAfter(input);
      await budgetMoves.takeBackAvailable(input);
    });
  }

  public async resetOverfunded(input: ResetInput): Promise<void> {
    if (input.month !== getMonthOf(input.today)) {
      throw new BadRequestError('Only this month’s overfunding can be reset');
    }
    await this.repository.runAtOnce(({ budgetMoves }) => budgetMoves.takeBackOverfunded(input));
  }

  private async recordAssigned({ month, categoryId, amount, was, now }: AssigningInput): Promise<Assignment> {
    const { assignments, targets, history } = this.repository;
    const before = await assignments.getAssigned(month, categoryId);
    requireAsSeen({ before, was, amount });
    const assignment = await assignments.assign({ month, categoryId, amount });
    await targets.giveBackAdded({ month, categoryId, amount: amount - before });
    await history.recordBudgetMove({ month, how: 'assign', sides: [[categoryId, amount - before]], now });
    return assignment;
  }

  private async moveBetween({ month, today, now, move }: MovingInput): Promise<void> {
    const { assignments, history } = this.repository;
    const { fromCategoryId, toCategoryId, amount } = move;
    const budget = await this.readBudget(month, today);
    requireEnough(budget, move);
    await assignments.moveMoney({ month, fromCategoryId, toCategoryId, amount });
    await this.rememberGivenUp(budget, move);
    const sides = [[fromCategoryId, -amount] as const, [toCategoryId, amount] as const];
    await history.recordBudgetMove({ month, how: 'move', sides, now });
  }

  private async readBudget(month: Month, today: IsoDate): Promise<BudgetMonth> {
    return computeBudget({ input: await this.repository.budget.readBudgetInput(today), month, current: getMonthOf(today) });
  }

  private async rememberGivenUp(budget: BudgetMonth, move: MoneyMove): Promise<void> {
    for (const line of listLinesOf(budget)) {
      const amount = computeGivenUpAfterMove(line, move);
      if (amount !== line.targetGivenUp) {
        await this.repository.targets.setGivenUp({ month: budget.month, categoryId: line.id, amount });
      }
    }
  }

  private async clearAssigned({ month, now }: Omit<MonthChange, 'today'>): Promise<void> {
    const { assignments, history } = this.repository;
    const saved = await assignments.listAssignments();
    await assignments.clearAssignments(month);
    const sides = saved.filter((assignment) => assignment.month === month).map(({ categoryId, amount }) => [categoryId, -amount] as const);
    await history.recordBudgetMove({ month, how: 'reset assigned', sides, now });
  }

  private async clearAssignedAfter({ month, now }: MonthChange): Promise<void> {
    const saved = await this.repository.assignments.listAssignments();
    const laterMonths = new Set(saved.map((assignment) => assignment.month).filter((each) => each > month));
    for (const later of laterMonths) {
      await this.clearAssigned({ month: later, now });
    }
  }

  private async takeBackAvailable({ categoryIds, ...change }: ResetInput): Promise<void> {
    const lines = findLinesToReset(await this.readBudget(change.month, change.today), categoryIds);
    await this.takeBack({ ...change, how: 'reset available', taken: lines.map((line) => ({ line, amount: line.available })) });
  }

  private async takeBackOverfunded({ categoryIds, ...change }: ResetInput): Promise<void> {
    const readMonth = await createMonthReader({ data: this.repository, today: change.today });
    const lines = findLinesToReset(readMonth(change.month), categoryIds);
    const taken = lines.map((line) => ({ line, amount: Math.max(line.surplus ?? 0, 0) }));
    await this.takeBack({ ...change, how: 'reset overfunded', taken });
  }

  private async takeBack({ month, how, taken, now }: TakeBackInput): Promise<void> {
    const { assignments, history } = this.repository;
    const changed = taken.filter(({ amount }) => amount !== 0);
    for (const { line, amount } of changed) {
      await assignments.assign({ month, categoryId: line.id, amount: line.assigned - amount });
    }
    const sides = changed.map(({ line, amount }) => [line.id, -amount] as const);
    await history.recordBudgetMove({ month, how, sides, now });
  }
}
