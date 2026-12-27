import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { transform } from 'esbuild';
import { CoverageReport, type V8CoverageEntry } from 'monocart-coverage-reports';
import { z } from 'zod';
import { apiRoutes } from '#packages/api/test/support/api-routes.ts';
import { listNeverRun } from '#scripts/e2e-coverage/src/list-never-run.ts';
import { isMeasured } from '#scripts/e2e-coverage/src/measured-files.ts';
import {
  API_COVERAGE_FOLDER,
  NEVER_RUN_FILE,
  REPORT_FOLDER,
  REQUESTS_FOLDER,
  SUMMARY_FILE,
} from '#scripts/e2e-coverage/src/recordings.ts';
import { sortByUse } from '#scripts/e2e-coverage/src/route-use.ts';
import { countFile, summarise } from '#scripts/e2e-coverage/src/summarise.ts';

const recordedRequest = z.object({
  method: z.string(),
  path: z.string(),
  isFromBrowser: z.boolean(),
});

const readRequest = (line: string) => recordedRequest.parse(JSON.parse(line));

async function readRequests() {
  const files = await readdir(REQUESTS_FOLDER);
  const contents = await Promise.all(
    files.map((file) => readFile(path.join(REQUESTS_FOLDER, file), 'utf8')),
  );
  return contents.flatMap((content) =>
    content
      .trim()
      .split('\n')
      .map((line) => readRequest(line)),
  );
}

async function compileFileNobodyLoaded(entry: V8CoverageEntry): Promise<void> {
  const { code, map } = await transform(entry.source ?? '', {
    loader: entry.url.endsWith('x') ? 'tsx' : 'ts',
    jsx: 'automatic',
    sourcemap: true,
    sourcefile: entry.url,
  });
  const sourceMap: unknown = JSON.parse(map);
  Object.assign(entry, { source: code, sourceMap });
}

const report = new CoverageReport({
  name: 'End-to-end test coverage',
  outputDir: REPORT_FOLDER,
  reports: ['v8'],
  inline: true,
  entryFilter: ({ url }) => isMeasured(url),
  all: { dir: 'packages', filter: isMeasured, transformer: compileFileNobodyLoaded },
});
await report.addFromDir(API_COVERAGE_FOLDER);
const results = await report.generate();
if (!results) {
  throw new Error('No coverage was recorded. Run npm run test:e2e:coverage.');
}
const routes = sortByUse(apiRoutes(), await readRequests());
await writeFile(NEVER_RUN_FILE, listNeverRun(results.files));
await writeFile(
  SUMMARY_FILE,
  summarise(
    results.files.map((file) => countFile(file)),
    routes,
  ),
);
