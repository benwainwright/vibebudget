import {
  SEARCH_TEXT_PARAMETER,
  type BudgetMonth,
  type Category,
  type CategoryGroup,
  type Transaction,
} from '@budget/core';
import { describe, expect, it } from 'vitest';
import { LONGEST_ANSWER } from '#src/mcp/tool-answer.ts';
import { ALL_TOOLS } from '#src/mcp/tools/all-tools.ts';
import { captureLog } from '#test/support/captured-log.ts';
import { textContaining } from '#test/support/matchers.ts';
import { connectMcp, MCP_ADDRESS } from '#test/support/mcp-client.ts';
import { add, testApp } from '#test/support/people-fixtures.ts';

async function connected({ canChange = true, call = testApp.call } = {}) {
  const { token } = await call.body('POST', '/access-tokens', { name: 'Claude', canChange });
  return connectMcp({ app: testApp.app, token });
}

async function withFood(use: Awaited<ReturnType<typeof connected>>) {
  const group = await use.read<CategoryGroup>('create_category_group', { name: 'Everyday' });
  const food = await use.read<Category>('create_category', { groupId: group.id, name: 'Food' });
  const cash = await use.read<{ id: string }>('create_account', {
    name: 'Cash',
    type: 'cash',
    startingBalance: 10_000,
  });
  return { group, food, cash };
}

const linesIn = ({ groups }: BudgetMonth) => groups.flatMap(({ categories }) => categories);

describe('the MCP server', () => {
  it('turns away anyone without an access token, even with a session', async () => {
    const send = (authorization?: string) =>
      testApp.app.request(MCP_ADDRESS, {
        method: 'POST',
        ...(authorization !== undefined && { headers: { authorization } }),
      });
    expect(await send()).toHaveProperty('status', 401);
    expect(await send(`Bearer ${testApp.call.token}`)).toHaveProperty('status', 401);
    expect(await send('Bearer budget_pat_made-up.owner')).toHaveProperty('status', 401);
  });

  it('offers every tool to a token that can change things, and only reads to one that can’t', async () => {
    const { client } = await connected();
    const { tools } = await client.listTools();
    expect(tools.map(({ name }) => name)).toEqual(ALL_TOOLS.map(({ name }) => name));
    const reader = await connected({ canChange: false });
    const { tools: reads } = await reader.client.listTools();
    expect(reads.map(({ name }) => name)).toContain('get_budget_month');
    expect(reads.filter(({ annotations }) => annotations?.readOnlyHint !== true)).toEqual([]);
    expect(await reader.read('list_accounts')).toEqual([]);
    expect(client.getInstructions()).toContain('The app is at http://localhost.');
  });

  it('says what each tool takes, from the schemas the API checks', async () => {
    const { client } = await connected();
    const { tools } = await client.listTools();
    const schemaOf = (name: string) => tools.find((tool) => tool.name === name)?.inputSchema;
    expect(schemaOf('assign_to_category')).toEqual({
      type: 'object',
      properties: {
        month: { type: 'string', description: 'A month as YYYY-MM' },
        id: { type: 'string', minLength: 1 },
        amount: expect.objectContaining({
          type: 'integer',
          description: textContaining('Whole pence'),
        }) as unknown,
        was: expect.objectContaining({
          type: 'integer',
          description: textContaining('when last seen'),
        }) as unknown,
      },
      required: ['month', 'id', 'amount'],
      additionalProperties: false,
    });
    expect(schemaOf('list_spending_report_transactions')?.required).toEqual([
      'from',
      'to',
      'kind',
      'categories',
    ]);
    expect(schemaOf('list_accounts')?.properties).toEqual({});
  });

  it('turns away what isn’t MCP, and logs why', async () => {
    const lines = captureLog('warn');
    const { token } = await testApp.call.body('POST', '/access-tokens', {
      name: 'Odd',
      canChange: true,
    });
    const response = await testApp.app.request(MCP_ADDRESS, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'text/plain' },
      body: 'hello',
    });
    expect(response.status).toBe(415);
    expect(lines).toEqual([textContaining('MCP request refused')]);
  });

  it('works for clients that speak an older version of MCP', async () => {
    const { token } = await testApp.call.body('POST', '/access-tokens', {
      name: 'Old',
      canChange: true,
    });
    const { read } = await connectMcp({
      app: testApp.app,
      token,
      options: { versionNegotiation: { mode: 'legacy' } },
    });
    await read('create_account', { name: 'Cash', type: 'cash' });
    expect(await read('list_accounts')).toHaveLength(1);
  });
});

describe('using the MCP tools', () => {
  it('budgets, spends and reads it back', async () => {
    const mcp = await connected();
    const { food, cash } = await withFood(mcp);
    await mcp.read('assign_to_category', { month: '2026-12', id: food.id, amount: 5000 });
    await mcp.read('create_transaction', {
      accountId: cash.id,
      date: '2026-12-10',
      amount: -1250,
      payee: 'Bakery',
      categoryId: food.id,
    });
    const [line] = linesIn(await mcp.read<BudgetMonth>('get_budget_month', { month: '2026-12' }));
    expect(line).toMatchObject({ name: 'Food', assigned: 5000, activity: -1250, available: 3750 });
    const { items } = await mcp.read<{ items: Transaction[] }>('search_transactions', {
      [SEARCH_TEXT_PARAMETER]: 'payee ~ bak',
      limit: '5',
    });
    expect(items.map(({ payee }) => payee)).toEqual(['Bakery']);
    const months = await mcp.read<BudgetMonth[]>('get_budget_months', {
      months: '2026-11,2026-12',
    });
    expect(months.map(({ month }) => month)).toEqual(['2026-11', '2026-12']);
  });

  it('passes what a deletion needs, and a statement’s text', async () => {
    const mcp = await connected();
    const { group, food, cash } = await withFood(mcp);
    const treats = await mcp.read<Category>('create_category', {
      groupId: group.id,
      name: 'Treats',
    });
    await mcp.read('create_transaction', {
      accountId: cash.id,
      date: '2026-12-10',
      amount: -300,
      payee: 'Bakery',
      categoryId: treats.id,
    });
    await mcp.read('delete_category', { id: treats.id, moveTo: food.id });
    const [line] = linesIn(await mcp.read<BudgetMonth>('get_budget_month', { month: '2026-12' }));
    expect(line).toMatchObject({ name: 'Food', activity: -300 });
    const { isError, text } = await mcp.use('fill_account_from_statement', {
      id: cash.id,
      csv: 'not,a,statement',
    });
    expect({ isError, text }).toEqual({ isError: true, text: textContaining('Monzo') });
  });

  it('says why when the API refuses', async () => {
    const mcp = await connected();
    expect(await mcp.use('delete_account', { id: 'nobody' })).toEqual({
      isError: true,
      text: textContaining('nobody'),
    });
    expect(await mcp.use('get_budget_month', { month: 'December' })).toEqual({
      isError: true,
      text: textContaining('Expected a month in the form YYYY-MM'),
    });
  });

  it('refuses arguments a tool doesn’t have, and ids that would lead to another route', async () => {
    const mcp = await connected();
    const { food } = await withFood(mcp);
    expect(await mcp.use('update_category', { id: food.id, title: 'Meals' })).toHaveProperty(
      'isError',
      true,
    );
    expect(await mcp.use('delete_category', { id: '..' })).toEqual({
      isError: true,
      text: '“..” isn’t an id',
    });
    expect(await mcp.use('delete_category', { id: '../accounts/1' })).toHaveProperty(
      'isError',
      true,
    );
    expect(await mcp.read('list_categories')).toHaveProperty('categories', [food]);
  });

  it('asks for less when an answer is too long', async () => {
    const mcp = await connected();
    const { cash } = await withFood(mcp);
    const note = 'n'.repeat(2000);
    for (let count = 0; count * note.length < LONGEST_ANSWER; count++) {
      await testApp.repository.transactionEdits.createTransaction({
        accountId: cash.id,
        date: '2026-12-10',
        amount: -1,
        payee: 'Shop',
        memo: '',
        tags: [],
        categoryId: null,
        transferAccountId: null,
        note,
      });
    }
    expect(await mcp.use('search_transactions')).toEqual({
      isError: true,
      text: textContaining('too long'),
    });
    expect(await mcp.use('search_transactions', { limit: '2' })).toHaveProperty('isError', false);
  });

  it('only ever reaches the budget of the person whose token it is', async () => {
    const mine = await connected();
    await withFood(mine);
    const { call } = await add('Sam');
    const theirs = await connected({ call });
    expect(await theirs.read('list_accounts')).toEqual([]);
    await theirs.read('create_account', { name: 'Sam’s savings', type: 'savings' });
    expect(await mine.read('list_accounts')).toMatchObject([{ name: 'Cash' }]);
  });
});
