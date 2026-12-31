import { parseArgs } from 'node:util';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { spawn } from 'bun';
import { z } from 'zod';
import { describeRun, type TestRun } from '#scripts/validate-change/src/run-collector.ts';
import { shareOut } from '#scripts/share-tests/src/share-out.ts';
import { readTimes, UNIT_TIMES } from '#scripts/share-tests/src/test-times.ts';
import { tests } from './unit-files.ts';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    project: { type: 'string' },
    'test-name-pattern': { type: 'string', short: 't' },
    coverage: { type: 'boolean' },
    record: { type: 'string' },
    shard: { type: 'string' },
    background: { type: 'boolean' },
  },
});
const [part = 1, total = 1] = (values.shard ?? '1/1').split('/').map(Number);
const files = tests.filter(
  (file) =>
    (values.project === undefined || file.split('/', 2)[1] === values.project) &&
    (positionals.length === 0 || positionals.some((filter) => file.includes(filter.replace(/^\.\//, '')))),
);
const selected = shareOut({ files, times: readTimes(UNIT_TIMES), machines: total })[part - 1];
if (selected === undefined || selected.length === 0) {
  throw new Error('No matching unit tests');
}
const folder = values.record ?? (values.coverage === true ? 'coverage/shards' : undefined);
if (folder !== undefined) {
  mkdirSync(folder, { recursive: true });
}
const runs: TestRun[] = [];
const recorder = './scripts/validate-change/src/cli/test-recorder.ts';
const pattern = values['test-name-pattern'];
const recording = z.object({
  filesLoaded: z.array(z.string()),
  coverage: z.record(z.string(), z.unknown()),
});

function launch(test: string, { options, output }: { options: string[]; output: string | undefined }) {
  return spawn(
    [
      process.execPath,
      'test',
      '--timeout',
      '30000',
      '--preload',
      recorder,
      ...options,
      ...(pattern === undefined ? [] : ['-t', pattern]),
      './' + test,
    ],
    {
      stdout: 'pipe',
      stderr: 'pipe',
      env: {
        ...process.env,
        LOG_LEVEL: 'silent',
        UNIT_OUTPUT: output,
        UNIT_COVERAGE: values.coverage === true ? '1' : '0',
      },
    },
  );
}

async function finish(child: ReturnType<typeof launch>) {
  const [printed, complaints, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  process.stdout.write(printed);
  process.stderr.write(complaints);
  if (exitCode !== 0) {
    process.exitCode = 1;
  }
  return { exitCode, printed: printed + complaints };
}

async function run(test: string) {
  const isWeb = test.startsWith('packages/web/');
  const setupFiles = isWeb ? ['packages/web/test/support/setup.ts'] : [];
  const options = isWeb ? ['--environment=jsdom', '--preload', './packages/web/test/support/setup.ts'] : [];
  const output = folder === undefined ? undefined : folder + '/' + encodeURIComponent(test) + '.json';
  const start = performance.now();
  const { exitCode, printed } = await finish(launch(test, { options, output }));
  if (output === undefined) {
    return;
  }
  const duration = performance.now() - start;
  const report = existsSync(output) ? recording.parse(JSON.parse(readFileSync(output, 'utf8'))) : undefined;
  if (report !== undefined) {
    runs.push(...describeRun({ test, setupFiles, exitCode, output: printed, ...report }));
  }
  if (values.coverage !== true) {
    return;
  }
  const measured = exitCode === 0 && report !== undefined ? { duration, coverage: report.coverage } : undefined;
  writeFileSync(output, JSON.stringify({ test, output: printed, measured }));
}
const maximum = 4;
const workers = Math.min(maximum, Math.ceil(availableParallelism() / (values.background === true ? 2 : 1)));
const queue = selected.values();
await Promise.all(
  Array.from({ length: workers }, async () => {
    for (const file of queue) {
      await run(file);
    }
  }),
);
if (values.record !== undefined) {
  writeFileSync(values.record + '/runs.json', JSON.stringify(runs));
}
if (values.coverage === true && values.shard === undefined && Number(process.exitCode ?? 0) === 0) {
  await import('./unit-times-reporter.ts');
}
