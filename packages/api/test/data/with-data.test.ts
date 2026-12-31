import { sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { describe, expect, it, vi } from 'bun:test';
import { requireEtag } from '#src/app/answer-not-modified.ts';
import { READ_SOURCES } from '#src/data/read-sources.ts';
import { createWithData } from '#src/data/with-data.ts';
import { perTest } from '#test/support/per-test.ts';
import { createRepository, databaseOf } from '#test/support/repository.ts';

const SETTINGS_KEYS = ['payees-not-same', 'dismissedScheduleSuggestions', 'dashboard', 'notifications', 'monthReviewed'];

const held = perTest(async () => {
  const { repository } = await createRepository();
  const day = vi.fn(() => '2026-12-14');
  const withData = createWithData(repository);
  const app = new Hono()
    .use(requireEtag('build'))
    .get('/rules', withData({ read: ['rules.listRules'], addToEtag: day }), async (context) =>
      context.json(await context.var.data.rules.listRules()),
    )
    .get(
      '/groups',
      withData({
        read: ['categories.listGroups'],
        readWhen: { reads: ['scenarios.listScenarios'], isNeeded: (context) => context.req.query('scenarios') !== undefined },
        sources: ['payee_tags'],
      }),
      async (context) => context.json(await context.var.data.categories.listGroups()),
    )
    .get('/writes', withData({ write: ['categories'] }), async (context) =>
      context.json(await context.var.data.categories.createGroup('Bills')),
    );
  const readTag = async (path: string) => {
    const { headers } = await app.request(path);
    return headers.get('etag');
  };
  const isUnchangedAfter = async (path: string, change: () => unknown) => {
    const before = await readTag(path);
    await change();
    return before === (await readTag(path));
  };
  return { app, repository, day, readTag, isUnchangedAfter };
});

const addScenario = () => held.repository.scenarios.createScenario({ name: 'Raise', overlay: { edits: [] } } as never);

describe('withData', () => {
  it('tags a read with only what it depends on', async () => {
    const { repository, isUnchangedAfter, day } = held;
    expect(await isUnchangedAfter('/rules', () => repository.categories.createGroup('Bills'))).toBe(true);
    expect(await isUnchangedAfter('/groups', () => repository.categories.createGroup('Fun'))).toBe(false);
    expect(await isUnchangedAfter('/groups', () => repository.payees.setPayeeTags({ payee: 'Cafe', tags: ['treats'] }))).toBe(false);
    expect(await isUnchangedAfter('/rules', () => day.mockReturnValue('2026-12-15'))).toBe(false);
  });

  it('counts a read that’s only sometimes needed when it is', async () => {
    const { isUnchangedAfter } = held;
    expect(await isUnchangedAfter('/groups', addScenario)).toBe(true);
    expect(await isUnchangedAfter('/groups?scenarios', addScenario)).toBe(false);
  });

  it('never tags a route that writes', async () => {
    const response = await held.app.request('/writes');
    expect(response.status).toBe(200);
    expect(response.headers.get('etag')).toBeNull();
  });

  it('gives a route only the stores it asks for', async () => {
    const withData = createWithData(held.repository);
    const app = new Hono().get('/', withData({ read: ['rules.listRules'] }), (context) => context.json(Object.keys(context.var.data)));
    const response = await app.request('/');
    expect(await response.json()).toEqual(['rules']);
  });
});

describe('what reads depend on', () => {
  it('is always tables whose changes are counted, or settings counted apart', async () => {
    const { rows } = await databaseOf(held.repository).execute<{ name: string }>(
      sql`select distinct tgrelid::regclass::text as name from pg_trigger join pg_proc on pg_proc.oid = tgfoid where proname = 'bump_data_version'`,
    );
    const counted = new Set<string>([...rows.map(({ name }) => name), ...SETTINGS_KEYS]);
    const sources = Object.values<Record<string, readonly string[]>>(READ_SOURCES).flatMap((methods) => Object.values(methods).flat());
    expect(sources.filter((source) => !counted.has(source))).toEqual([]);
  });

  it.each(SETTINGS_KEYS)('counts changes to the %s setting apart', async (key) => {
    const { copies, settings } = held.repository;
    const before = await copies.listRevisions([key]);
    await settings.setSetting(key, []);
    expect(await copies.listRevisions([key])).not.toEqual(before);
  });
});
