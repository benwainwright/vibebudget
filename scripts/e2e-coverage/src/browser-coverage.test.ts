import { describe, expect, it } from 'vitest';
import { toSourceFiles } from './browser-coverage.ts';

const withMap = (map: unknown) =>
  `run();\n//# sourceMappingURL=data:application/json;base64,${Buffer.from(JSON.stringify(map)).toString('base64')}\n`;

const served = (version: string) => ({
  url: 'http://localhost:5174/src/run.ts',
  source: `import { sum } from "/deps/sum.js?v=${version}";\n${withMap({ version: 3, sources: ['run.ts'], mappings: 'AAAA' })}`,
});

describe('turning what the browser ran into source files', () => {
  it('names each script after its file, in its source map too', () => {
    const source = withMap({ version: 3, sources: ['cache.ts'], mappings: 'AAAA' });
    const functions = [{ functionName: 'run' }];

    expect(
      toSourceFiles([{ url: 'http://localhost:5174/src/cache/cache.ts', source, functions }]),
    ).toEqual([
      {
        url: 'packages/web/src/cache/cache.ts',
        source,
        functions,
        sourceMap: { version: 3, sources: ['packages/web/src/cache/cache.ts'], mappings: 'AAAA' },
      },
    ]);
  });

  it('takes the same file served by two machines as one, though each names its own build', () => {
    const [one] = toSourceFiles([served('91ee9f7e')]);
    const [other] = toSourceFiles([served('0c3a56d2')]);

    expect(one).toEqual(other);
    expect(one?.source).toHaveLength(served('91ee9f7e').source.length);
  });

  it('leaves out scripts that aren’t the app’s own', () => {
    expect(
      toSourceFiles([{ url: 'http://localhost:5174/@vite/client', source: withMap({}) }]),
    ).toEqual([]);
  });

  it.each([{ source: 'export {};' }, { source: withMap(null) }, { source: withMap('map') }, {}])(
    'leaves out a script without a source map: %o',
    (script) => {
      expect(toSourceFiles([{ url: 'http://localhost:5174/src/types.ts', ...script }])).toEqual([]);
    },
  );
});
