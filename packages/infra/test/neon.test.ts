import { afterEach, describe, expect, it, vi } from 'vitest';
import { neonProjectProvider } from '../src/neon.ts';

const inputs = { apiKey: 'key', name: 'budget', regionId: 'aws-eu-west-2', pgVersion: 17 };

function stubFetch(response: Response) {
  const fetch = vi.fn(async (_input: string, _init?: RequestInit) => response);
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('Neon dynamic provider', () => {
  it('creates a project and returns the pooled connection string', async () => {
    const fetch = stubFetch(
      Response.json({
        project: { id: 'gentle-river-1' },
        connection_uris: [
          {
            connection_uri: 'postgresql://user:pw@ep-cool-1.eu-west-2.aws.neon.tech/neondb?sslmode=require',
            connection_parameters: { host: 'ep-cool-1.eu-west-2.aws.neon.tech', pooler_host: 'ep-cool-1-pooler.eu-west-2.aws.neon.tech' },
          },
        ],
      }),
    );
    const result = await neonProjectProvider.create(inputs);
    expect(result).toEqual({
      id: 'gentle-river-1',
      outs: {
        ...inputs,
        projectId: 'gentle-river-1',
        pooledUri: 'postgresql://user:pw@ep-cool-1-pooler.eu-west-2.aws.neon.tech/neondb?sslmode=require',
      },
    });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://console.neon.tech/api/v2/projects');
    expect(JSON.parse(init.body as string)).toEqual({ project: { name: 'budget', region_id: 'aws-eu-west-2', pg_version: 17 } });
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer key');
  });

  it('reports API failures', async () => {
    stubFetch(new Response('quota exceeded', { status: 422 }));
    await expect(neonProjectProvider.create(inputs)).rejects.toThrow(/\(422\): quota exceeded/);
    stubFetch(Response.json({ project: { id: 'x' }, connection_uris: [] }));
    await expect(neonProjectProvider.create(inputs)).rejects.toThrow(/no connection details/);
  });

  it('replaces the database only when its identity changes', async () => {
    const olds = { ...inputs, projectId: 'p', pooledUri: 'u' };
    expect(await neonProjectProvider.diff!('p', olds, inputs)).toEqual({ changes: false, replaces: [], deleteBeforeReplace: false });
    expect(await neonProjectProvider.diff!('p', olds, { ...inputs, apiKey: 'new' })).toMatchObject({ changes: true, replaces: [] });
    expect(await neonProjectProvider.diff!('p', olds, { ...inputs, regionId: 'aws-us-east-2' })).toMatchObject({
      changes: true,
      replaces: ['regionId'],
    });
    expect(await neonProjectProvider.update!('p', olds, { ...inputs, apiKey: 'new' })).toEqual({ outs: { ...olds, apiKey: 'new' } });
  });

  it('deletes the project, ignoring one that is already gone', async () => {
    const fetch = stubFetch(new Response('{}', { status: 200 }));
    await neonProjectProvider.delete!('p 1', { ...inputs, projectId: 'p 1', pooledUri: 'u' });
    expect(fetch.mock.calls[0]?.[0]).toBe('https://console.neon.tech/api/v2/projects/p%201');
    stubFetch(new Response('', { status: 404 }));
    await neonProjectProvider.delete!('p', { ...inputs, projectId: 'p', pooledUri: 'u' });
    stubFetch(new Response('nope', { status: 500 }));
    await expect(neonProjectProvider.delete!('p', { ...inputs, projectId: 'p', pooledUri: 'u' })).rejects.toThrow(/\(500\)/);
  });
});
