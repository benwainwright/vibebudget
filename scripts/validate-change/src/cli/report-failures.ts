import { mkdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { LIST_ALL_FILES } from '#scripts/validate-change/src/codebase.ts';
import { reportNewFailures } from '#scripts/validate-change/src/failure-reports.ts';
import { readPasses } from '#scripts/validate-change/src/pass-store.ts';
import { readCheckedCode } from '#scripts/validate-change/src/run-tests.ts';
import { isTextList } from '#scripts/validate-change/src/shapes.ts';
import { PASSED_TESTS, tools } from './tools.ts';

const readReported = (file: string): string[] => {
  try {
    const reported: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return isTextList(reported) ? reported : [];
  } catch {
    return [];
  }
};

const [stateFile = ''] = process.argv.slice(2);
const startedAt = new Date();
const { takeFingerprint } = await readCheckedCode(tools, LIST_ALL_FILES);
const { message, reported } = reportNewFailures({
  passes: readPasses(PASSED_TESTS),
  takeFingerprint,
  reported: readReported(stateFile),
});
mkdirSync(path.dirname(stateFile), { recursive: true });
writeFileSync(stateFile, JSON.stringify(reported));
utimesSync(stateFile, startedAt, startedAt);
process.stdout.write(message);
