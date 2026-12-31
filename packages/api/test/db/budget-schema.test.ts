import { findValueIfKnown, hasText } from '@budget/core';
import type { Pool } from 'pg';
import { describe, expect, it, vi } from 'bun:test';
import { getBudgetSchemaName, dropBudget, wrapPoolIn } from '#src/db/budget-schema.ts';
import type { Database } from '#src/db/client.ts';

const NAME = `budget_${'a'.repeat(32)}`;
const LOOK = `set local search_path to "${NAME}"`;

function fakePool(fails: Record<string, string> = {}) {
  const asked: string[] = [];
  const release = vi.fn();
  const query = vi.fn((query: string | { text: string }) => {
    const text = typeof query === 'string' ? query : query.text;
    asked.push(text);
    if (hasText(findValueIfKnown(fails, text))) {
      throw new Error(findValueIfKnown(fails, text));
    }
    return Promise.resolve({ rows: [text] });
  });
  const pool = { connect: () => Promise.resolve({ query, release }) } as unknown as Pool;
  return { asked, release, pool: wrapPoolIn(pool, NAME) };
}

describe('a budget’s connections', () => {
  it('look in its schema for a single query, and only for that', async () => {
    const { asked, release, pool } = fakePool();
    expect(await pool.query({ text: 'select 1' } as never, [])).toEqual<unknown>({ rows: ['select 1'] });
    expect(asked).toEqual([`begin; ${LOOK}`, 'select 1', 'commit']);
    expect(release).toHaveBeenCalledWith(undefined);
  });

  it('look in its schema for a whole transaction', async () => {
    const { asked, release, pool } = fakePool();
    const client = await pool.connect();
    for (const text of ['begin', 'select 1', 'commit']) {
      await client.query({ text } as never, []);
    }
    client.release();
    expect(asked).toEqual([`begin; ${LOOK}`, 'select 1', 'commit']);
    expect(release).toHaveBeenCalled();
  });

  it('undo a query that fails, and close if they can’t', async () => {
    const { asked, release, pool } = fakePool({ bad: 'no such table' });
    await expect(pool.query({ text: 'bad' } as never, [])).rejects.toThrow('no such table');
    expect(asked.at(-1)).toBe('rollback');
    expect(release).toHaveBeenCalledWith(undefined);
    const gone = fakePool({ bad: 'connection lost', rollback: 'not connected' });
    await expect(gone.pool.query({ text: 'bad' } as never, [])).rejects.toThrow('connection lost');
    expect(gone.release).toHaveBeenCalledWith(expect.objectContaining({ message: 'not connected' }));
  });
});

it('never puts anything but a budget’s name in SQL', async () => {
  expect(getBudgetSchemaName('0a1b2c3d-0000-4000-8000-000000000000')).toBe('budget_0a1b2c3d000040008000000000000000');
  expect(() => getBudgetSchemaName('x"; drop schema public')).toThrow('isn’t the name of a budget’s schema');
  const database = Object.create(null) as Database;
  await expect(dropBudget(database, 'public')).rejects.toThrow('isn’t the name of a budget’s schema');
});
