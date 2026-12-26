import {
  INCOME_CATEGORY_ID,
  computeBudget,
  formatMoney,
  linesOf,
  monthOf,
  moveMoneySchema,
  resetSchema,
  type BudgetCategoryLine,
  type BudgetMonth,
  type BudgetMoveKind,
  type Minor,
  type Month,
} from '@budget/core';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { z } from 'zod';
import { BadRequestError } from '#src/errors.ts';
import { HttpStatus } from '#src/http-status.ts';
import { type AppContext, monthParameter } from '#src/routes/context.ts';
import { monthReader } from './month-reader.ts';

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

interface TakeBackInput {
  writer: BudgetWriter;
  month: Month;
  how: BudgetMoveKind;
  taken: readonly { line: BudgetCategoryLine; amount: Minor }[];
}

async function takeBack({ writer: { repository, now }, month, how, taken }: TakeBackInput): Promise<void> {
  const changed = taken.filter(({ amount }) => amount !== 0);
  for (const { line, amount } of changed) {
    await repository.assignments.assign({ month, categoryId: line.id, amount: line.assigned - amount });
  }
  const sides = changed.map(({ line, amount }) => [line.id, -amount] as const);
  await repository.history.recordBudgetMove({ month, how, sides, now: now() });
}

interface ResetInput {
  writer: BudgetWriter;
  month: Month;
  categoryIds?: readonly string[] | undefined;
}

const linesToReset = (budget: BudgetMonth, categoryIds: ResetInput['categoryIds']): BudgetCategoryLine[] =>
  linesOf(budget).filter((line) => categoryIds?.includes(line.id) ?? true);

async function resetAvailable({ writer, month, categoryIds }: ResetInput): Promise<void> {
  const lines = linesToReset(await readBudget(writer, month), categoryIds);
  await takeBack({ writer, month, how: 'reset available', taken: lines.map((line) => ({ line, amount: line.available })) });
}

async function resetOverfunded({ writer, month, categoryIds }: ResetInput): Promise<void> {
  const today = writer.today();
  if (month !== monthOf(today)) {
    throw new BadRequestError('Only this month’s overfunding can be reset');
  }
  const readMonth = await monthReader({ repository: writer.repository, today });
  const lines = linesToReset(readMonth(month), categoryIds);
  const taken = lines.map((line) => ({ line, amount: Math.max(line.surplus ?? 0, 0) }));
  await takeBack({ writer, month, how: 'reset overfunded', taken });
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

    .post('/budget/:month/reset-available', zValidator('param', monthParameter), zValidator('json', resetSchema), async (request) => {
      await resetAvailable({ writer: context, ...request.req.valid('param'), ...request.req.valid('json') });
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/budget/:month/reset-overfunded', zValidator('param', monthParameter), zValidator('json', resetSchema), async (request) => {
      await resetOverfunded({ writer: context, ...request.req.valid('param'), ...request.req.valid('json') });
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/budget/:month/move', zValidator('param', monthParameter), zValidator('json', moveMoneySchema), async (request) => {
      await moveMoney({ writer: context, month: request.req.valid('param').month, move: request.req.valid('json') });
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}
