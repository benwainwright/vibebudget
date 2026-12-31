import { listFilesRun } from './functions-run.ts';

interface TestFiles {
  test: string;
  filesLoaded: string[];
  setupFiles: string[];
}

export interface TestRun extends TestFiles {
  filesRun: string[];
  failure?: string;
}

interface Recording extends TestFiles {
  exitCode: number;
  coverage: unknown;
  output: string;
}

export function describeRun({ exitCode, coverage, output, ...files }: Recording): TestRun[] {
  if (coverage === undefined) {
    return [];
  }
  const run = { ...files, filesRun: listFilesRun(coverage) };
  return [exitCode === 0 ? run : { ...run, failure: output }];
}
