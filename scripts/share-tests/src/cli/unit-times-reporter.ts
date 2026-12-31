import { branchInfo, range } from '#scripts/share-tests/src/branch-info.ts';
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { createCoverageMap } from 'istanbul-lib-coverage';
import { createInstrumenter } from 'istanbul-lib-instrument';
import { createContext } from 'istanbul-lib-report';
import { create } from 'istanbul-reports';
import { z } from 'zod';
import { findMissing } from '#scripts/share-tests/src/find-missing.ts';
import { summariseUnits, type UnitFile } from '#scripts/share-tests/src/summarise-units.ts';
import { UNIT_TIMES, writeTimes } from '#scripts/share-tests/src/test-times.ts';
import { sources, tests } from './unit-files.ts';

const functionsKey = 'f';
const branchesKey = 'b';
const statementsKey = 's';
const counts = z.record(z.string(), z.number());
const branchCounts = z.array(z.number());
const functionInfo = z.object({ name: z.string(), decl: range, loc: range, line: z.number() });
const fileCoverage = z.object({
  path: z.string(),
  [statementsKey]: counts,
  [functionsKey]: counts,
  [branchesKey]: z.record(z.string(), branchCounts),
  statementMap: z.record(z.string(), range),
  fnMap: z.record(z.string(), functionInfo),
  branchMap: z.record(z.string(), branchInfo),
});
const measurement = z.object({
  duration: z.number(),
  coverage: z.record(z.string(), fileCoverage),
});
const report = z.object({
  test: z.string(),
  output: z.string(),
  measured: measurement.optional(),
});
const coverageMap = createCoverageMap({});
const times = new Map<string, number>();
const finished: UnitFile[] = [];
const folder = 'coverage/shards';
const names = existsSync(folder) ? readdirSync(folder) : [];
for (const name of names) {
  const { test, output, measured } = report.parse(JSON.parse(readFileSync(folder + '/' + name, 'utf8')));
  finished.push({ test, output });
  if (measured === undefined) {
    continue;
  }
  times.set(test, measured.duration);
  for (const file of Object.values(measured.coverage)) {
    if (sources.includes(file.path)) {
      coverageMap.addFileCoverage(file);
    }
  }
}
const neverRun = findMissing({ files: tests, ran: finished.map(({ test }) => test) });
const totals = summariseUnits(finished, neverRun);
const summaryPage = process.env['GITHUB_STEP_SUMMARY'];
if (summaryPage !== undefined) {
  appendFileSync(summaryPage, totals);
}
process.on('exit', () => {
  process.stdout.write(`\n${totals}`);
});
const missing = findMissing({ files: tests, ran: times.keys() });
if (missing.length > 0) {
  throw new Error('These tests failed or didn’t run: ' + missing.join(', '));
}
writeTimes(UNIT_TIMES, times);

for (const file of sources) {
  if (coverageMap.files().includes(file)) {
    continue;
  }

  const instrumenter = createInstrumenter({
    esModules: true,
    parserPlugins: ['typescript', 'jsx', 'importAttributes'],
  });
  instrumenter.instrumentSync(readFileSync(file, 'utf8'), file);
  coverageMap.addFileCoverage(instrumenter.lastFileCoverage());
}
const context = createContext({ coverageMap, dir: 'coverage' });
for (const kind of ['text', 'html', 'json-summary'] as const) {
  create(kind).execute(context);
}
const summary = coverageMap.getCoverageSummary();
for (const metric of [summary.lines, summary.functions, summary.branches, summary.statements]) {
  if (metric.covered !== metric.total) {
    throw new Error('Incomplete coverage');
  }
}
