import {
  INCOME_CATEGORY_ID,
  computeBudget,
  formatMoney,
  computeGivenUpAfterAdding,
  computeGivenUpAfterTaking,
  listLinesOf,
  getMonthOf,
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
import type { Access } from '#src/data/with-data.ts';
import { type AppContext, monthParameter } from '#src/routes/context.ts';
import { BUDGET_READS } from './budget-data.ts';
import { createMonthReader } from './month-reader.ts';

const MOVES_DATA = { read: BUDGET_READS, write: ['assignments', 'history', 'targets'] } as const;

type MovesData = Access<(typeof BUDGET_READS)[number], (typeof MOVES_DATA.write)[number]>;
type BudgetWriter = Pick<AppContext, 'readNow' | 'readToday'> & { data: MovesData };
type MoneyMove = z.infer<typeof moveMoneySchema>;

async function readBudget({ data, readToday }: BudgetWriter, month: Month): Promise<BudgetMonth> {
  return computeBudget({ input: await data.budget.readBudgetInput(readToday()), month, current: getMonthOf(readToday()) });
}

async function clearAssigned({ data, readNow }: BudgetWriter, month: Month): Promise<void> {
  const assignments = await data.assignments.listAssignments();
  const assigned = assignments.filter((assignment) => assignment.month === month);
  await data.assignments.clearAssignments(month);
  const changes = assigned.map(({ categoryId, amount }) => [categoryId, -amount] as const);
  await data.history.recordBudgetMove({ month, how: 'reset assigned', sides: changes, now: readNow() });
}

async function resetAssigned(writer: BudgetWriter, month: Month): Promise<void> {
  await clearAssigned(writer, month);
  await writer.data.targets.clearGivenUp(month);
}

async function clearAssignedAfter(writer: BudgetWriter, month: Month): Promise<void> {
  const assignments = await writer.data.assignments.listAssignments();
  const laterMonths = new Set(assignments.map((assignment) => assignment.month).filter((each) => each > month));
  for (const later of laterMonths) {
    await clearAssigned(writer, later);
  }
}

interface TakeBackInput {
  writer: BudgetWriter;
  month: Month;
  how: BudgetMoveKind;
  taken: readonly { line: BudgetCategoryLine; amount: Minor }[];
}

async function takeBack({ writer: { data, readNow }, month, how, taken }: TakeBackInput): Promise<void> {
  const changed = taken.filter(({ amount }) => amount !== 0);
  for (const { line, amount } of changed) {
    await data.assignments.assign({ month, categoryId: line.id, amount: line.assigned - amount });
  }
  const sides = changed.map(({ line, amount }) => [line.id, -amount] as const);
  await data.history.recordBudgetMove({ month, how, sides, now: readNow() });
}

interface ResetInput {
  writer: BudgetWriter;
  month: Month;
  categoryIds?: readonly string[] | undefined;
}

const findLinesToReset = (budget: BudgetMonth, categoryIds: ResetInput['categoryIds']): BudgetCategoryLine[] =>
  listLinesOf(budget).filter((line) => categoryIds?.includes(line.id) ?? true);

async function resetAvailable({ writer, month, categoryIds }: ResetInput): Promise<void> {
  const lines = findLinesToReset(await readBudget(writer, month), categoryIds);
  await takeBack({ writer, month, how: 'reset available', taken: lines.map((line) => ({ line, amount: line.available })) });
}

async function resetOnwards(writer: BudgetWriter, month: Month): Promise<void> {
  await clearAssignedAfter(writer, month);
  await resetAvailable({ writer, month });
}

async function resetOverfunded({ writer, month, categoryIds }: ResetInput): Promise<void> {
  const today = writer.readToday();
  if (month !== getMonthOf(today)) {
    throw new BadRequestError('Only this month’s overfunding can be reset');
  }
  const readMonth = await createMonthReader({ data: writer.data, today });
  const lines = findLinesToReset(readMonth(month), categoryIds);
  const taken = lines.map((line) => ({ line, amount: Math.max(line.surplus ?? 0, 0) }));
  await takeBack({ writer, month, how: 'reset overfunded', taken });
}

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

interface RememberGivenUpInput {
  data: MovesData;
  budget: BudgetMonth;
  move: MoneyMove;
}

async function rememberGivenUp({ data, budget, move }: RememberGivenUpInput): Promise<void> {
  for (const line of listLinesOf(budget)) {
    const amount = computeGivenUpAfterMove(line, move);
    if (amount !== line.targetGivenUp) {
      await data.targets.setGivenUp({ month: budget.month, categoryId: line.id, amount });
    }
  }
}

async function moveMoney({ writer, month, move }: { writer: BudgetWriter; month: Month; move: MoneyMove }): Promise<void> {
  const { data, readNow } = writer;
  const { fromCategoryId, toCategoryId, amount } = move;
  const budget = await readBudget(writer, month);
  requireEnough(budget, move);
  await data.assignments.moveMoney({ month, fromCategoryId, toCategoryId, amount });
  await rememberGivenUp({ data, budget, move });
  const sides = [[fromCategoryId, -amount] as const, [toCategoryId, amount] as const];
  await data.history.recordBudgetMove({ month, how: 'move', sides, now: readNow() });
}

function createResetRoutes(context: AppContext) {
  const { withData } = context;
  return new Hono()
    .post('/budget/:month/reset', withData(MOVES_DATA), zValidator('param', monthParameter), async (request) => {
      await resetAssigned({ ...context, data: request.var.data }, request.req.valid('param').month);
      return request.json({ ok: true }, HttpStatus.Ok);
    })

    .post(
      '/budget/:month/reset-available',
      withData(MOVES_DATA),
      zValidator('param', monthParameter),
      zValidator('json', resetSchema),
      async (request) => {
        const writer = { ...context, data: request.var.data };
        await resetAvailable({ writer, ...request.req.valid('param'), ...request.req.valid('json') });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    )

    .post('/budget/:month/reset-onwards', withData(MOVES_DATA), zValidator('param', monthParameter), async (request) => {
      await resetOnwards({ ...context, data: request.var.data }, request.req.valid('param').month);
      return request.json({ ok: true }, HttpStatus.Ok);
    });
}

export function moveRoutes(context: AppContext) {
  const { withData } = context;
  return new Hono()
    .route('/', createResetRoutes(context))

    .post(
      '/budget/:month/reset-overfunded',
      withData(MOVES_DATA),
      zValidator('param', monthParameter),
      zValidator('json', resetSchema),
      async (request) => {
        const writer = { ...context, data: request.var.data };
        await resetOverfunded({ writer, ...request.req.valid('param'), ...request.req.valid('json') });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    )

    .post(
      '/budget/:month/move',
      withData(MOVES_DATA),
      zValidator('param', monthParameter),
      zValidator('json', moveMoneySchema),
      async (request) => {
        const writer = { ...context, data: request.var.data };
        await moveMoney({ writer, month: request.req.valid('param').month, move: request.req.valid('json') });
        return request.json({ ok: true }, HttpStatus.Ok);
      },
    );
}
