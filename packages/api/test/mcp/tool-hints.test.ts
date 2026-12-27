import { valueIfKnown } from '@budget/core';
import { describe, expect, it } from 'vitest';
import { refuse, toolAnswer, LONGEST_ANSWER } from '#src/mcp/tool-answer.ts';
import { connectMcp } from '#test/support/mcp-client.ts';
import { testApp } from '#test/support/people-fixtures.ts';

async function hinted(
  hint: 'readOnlyHint' | 'destructiveHint' | 'idempotentHint' | 'openWorldHint',
) {
  const { token } = await testApp.call.body('POST', '/access-tokens', {
    name: 'Claude',
    canChange: true,
  });
  const { client } = await connectMcp({ app: testApp.app, token });
  const { tools } = await client.listTools();
  const names = tools
    .filter(
      ({ annotations }) => annotations !== undefined && valueIfKnown(annotations, hint) === true,
    )
    .map(({ name }) => name);
  return { all: tools.map(({ name }) => name), names };
}

describe('what each tool says of itself', () => {
  it('is that it only reads when it changes nothing', async () => {
    const { names } = await hinted('readOnlyHint');
    expect(names).toEqual(expect.arrayContaining(['get_budget_month', 'list_accounts']));
    expect(names).not.toContain('assign_to_category');
    expect(names).not.toContain('create_category');
  });

  it('is that it can lose something when it deletes, resets, merges or moves money between pots', async () => {
    const { all, names } = await hinted('destructiveHint');
    expect(names).toEqual(
      expect.arrayContaining(['delete_category', 'merge_payees', 'move_pots_to_match_budget']),
    );
    expect(names).toEqual(
      expect.arrayContaining(all.filter((name) => /^delete_|^reset_/.test(name))),
    );
    expect(names).not.toContain('get_budget_month');
    expect(names).not.toContain('create_category');
    expect(names).not.toContain('assign_to_category');
  });

  it('is that asking twice is the same as once, unless it adds something', async () => {
    const { names } = await hinted('idempotentHint');
    expect(names).toEqual(
      expect.arrayContaining(['get_budget_month', 'assign_to_category', 'delete_category']),
    );
    expect(names).not.toContain('create_category');
  });

  it('is never that it reaches beyond the app', async () => {
    expect(await hinted('openWorldHint')).toHaveProperty('names', []);
  });
});

describe('an answer to a tool', () => {
  it('is sent up to the longest there can be', async () => {
    const longest = 'x'.repeat(LONGEST_ANSWER);
    expect(await toolAnswer(new Response(longest))).toEqual({
      content: [{ type: 'text', text: longest }],
    });
    expect(await toolAnswer(new Response(`${longest}x`))).toMatchObject({ isError: true });
    expect(refuse('No')).toEqual({ content: [{ type: 'text', text: 'No' }], isError: true });
  });
});
