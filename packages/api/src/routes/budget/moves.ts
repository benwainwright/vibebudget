import {
  INCOME_CATEGORY_ID,
  computeBudget,
  formatMoney,
  linesOf,
  moveMoneySchema,
  toIsoDate,
  type BudgetMonth,
  type Minor,
  type Month,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { z } from 'zod';
import { BadRequestError } from '../../errors.ts';
import { HttpStatus } from '../../http-status.ts';
import { type AppContext, monthParam } from '../context.ts';

type BudgetWriter = Pick<AppContext, 'repository' | 'now'>;
type MoneyMove = z.infer<typeof moveMoneySchema>;

async function readBudget({ repository, now }: BudgetWriter, month: Month): Promise<BudgetMonth> {
  return computeBudget(await repository.budget.budgetInput(toIsoDate(now())), month);
}

async function resetAssigned({ repository, now }: BudgetWriter, month: Month): Promise<void> {
  const assigned = (await repository.assignments.listAssignments()).filter((assignment) => assignment.month === month);
  await repository.assignments.clearAssignments(month);
  const changes = assigned.map(({ categoryId, amount }) => [categoryId, -amount] as const);
  await repository.history.recordBudgetMove(month, 'reset assigned', changes, now());
}

/**
 * Leaves every category with exactly nothing available: what it hasn't
 * spent goes back to Ready to Assign, and what it overspent comes out of
 * it, even if that takes Ready to Assign below nothing. Leftovers from
 * earlier months come back too, so a category can end up with less than
 * nothing assigned.
 */
async function resetAvailable(writer: BudgetWriter, month: Month): Promise<void> {
  const { repository, now } = writer;
  const lines = linesOf(await readBudget(writer, month)).filter((line) => line.available !== 0);
  for (const line of lines) await repository.assignments.assign(month, line.id, line.assigned - line.available);
  const changes = lines.map((line) => [line.id, -line.available] as const);
  await repository.history.recordBudgetMove(month, 'reset available', changes, now());
}

/** Money a move can come from, by its name; undefined for a category that isn't there, which the move itself refuses. */
function sourceOfMove(budget: BudgetMonth, categoryId: string): { name: string; available: Minor } | undefined {
  if (categoryId === INCOME_CATEGORY_ID) return { name: 'Ready to Assign', available: budget.readyToAssign };
  return linesOf(budget).find((line) => line.id === categoryId);
}

function requireEnough(budget: BudgetMonth, { fromCategoryId, amount }: MoneyMove): void {
  const source = sourceOfMove(budget, fromCategoryId);
  if (!source || amount <= source.available) return;
  throw new BadRequestError(`${source.name} only has ${formatMoney(Math.max(source.available, 0))} to move`);
}

async function moveMoney(writer: BudgetWriter, month: Month, move: MoneyMove): Promise<void> {
  const { repository, now } = writer;
  const { fromCategoryId, toCategoryId, amount } = move;
  requireEnough(await readBudget(writer, month), move);
  await repository.assignments.moveMoney(month, fromCategoryId, toCategoryId, amount);
  const sides = [[fromCategoryId, -amount] as const, [toCategoryId, amount] as const];
  await repository.history.recordBudgetMove(month, 'move', sides, now());
}

/** Moving a month's money between categories, and back to Ready to Assign. */
export function moveRoutes(context: AppContext) {
  return new Hono()
    .post('/budget/:month/reset', zValidator('param', monthParam), async (c) => {
      await resetAssigned(context, c.req.valid('param').month);
      return c.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/budget/:month/reset-available', zValidator('param', monthParam), async (c) => {
      await resetAvailable(context, c.req.valid('param').month);
      return c.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/budget/:month/move', zValidator('param', monthParam), zValidator('json', moveMoneySchema), async (c) => {
      await moveMoney(context, c.req.valid('param').month, c.req.valid('json'));
      return c.json({ ok: true }, HttpStatus.Ok);
    });
}
