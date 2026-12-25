import {
  INCOME_CATEGORY_ID,
  computeBudget,
  formatMoney,
  linesOf,
  moveMoneySchema,
  type BudgetMonth,
  type Minor,
  type Month,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { z } from 'zod';
import { BadRequestError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, monthParameter } from '#src/routes/context.ts';

type BudgetWriter = Pick<AppContext, 'repository' | 'now' | 'today'>;
type MoneyMove = z.infer<typeof moveMoneySchema>;

async function readBudget({ repository, today }: BudgetWriter, month: Month): Promise<BudgetMonth> {
  return computeBudget({ input: await repository.budget.budgetInput(today()), month });
}

async function resetAssigned({ repository, now }: BudgetWriter, month: Month): Promise<void> {
  const assignments = await repository.assignments.listAssignments();
  const assigned = assignments.filter((assignment) => assignment.month === month);
  await repository.assignments.clearAssignments(month);
  const changes = assigned.map(({ categoryId, amount }) => [categoryId, -amount] as const);
  await repository.history.recordBudgetMove({ month, how: 'reset assigned', sides: changes, now: now() });
}

async function resetAvailable(writer: BudgetWriter, month: Month): Promise<void> {
  const { repository, now } = writer;
  const lines = linesOf(await readBudget(writer, month)).filter((line) => line.available !== 0);
  for (const line of lines) {
    await repository.assignments.assign({ month, categoryId: line.id, amount: line.assigned - line.available });
  }
  const changes = lines.map((line) => [line.id, -line.available] as const);
  await repository.history.recordBudgetMove({ month, how: 'reset available', sides: changes, now: now() });
}

function sourceOfMove(budget: BudgetMonth, categoryId: string): { name: string; available: Minor } | undefined {
  return categoryId === INCOME_CATEGORY_ID
    ? { name: 'Ready to Assign', available: budget.readyToAssign }
    : linesOf(budget).find((line) => line.id === categoryId);
}

function requireEnough(budget: BudgetMonth, { fromCategoryId, amount }: MoneyMove): void {
  const source = sourceOfMove(budget, fromCategoryId);
  if (!source || amount <= source.available) {
    return;
  }
  throw new BadRequestError(`${source.name} only has ${formatMoney({ amount: Math.max(source.available, 0) })} to move`);
}

async function moveMoney({ writer, month, move }: { writer: BudgetWriter; month: Month; move: MoneyMove }): Promise<void> {
  const { repository, now } = writer;
  const { fromCategoryId, toCategoryId, amount } = move;
  requireEnough(await readBudget(writer, month), move);
  await repository.assignments.moveMoney({ month, fromCategoryId, toCategoryId, amount });
  const sides = [[fromCategoryId, -amount] as const, [toCategoryId, amount] as const];
  await repository.history.recordBudgetMove({ month, how: 'move', sides, now: now() });
}

export function moveRoutes(context: AppContext) {
  return new Hono()
    .post('/budget/:month/reset', zValidator('param', monthParameter), async (request) => {
      await resetAssigned(context, request.req.valid('param').month);
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/budget/:month/reset-available', zValidator('param', monthParameter), async (request) => {
      await resetAvailable(context, request.req.valid('param').month);
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/budget/:month/move', zValidator('param', monthParameter), zValidator('json', moveMoneySchema), async (request) => {
      await moveMoney({ writer: context, month: request.req.valid('param').month, move: request.req.valid('json') });
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
