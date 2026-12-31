export interface UnitFile {
  readonly test: string;
  readonly output: string;
}

const COUNTS = {
  pass: /^ (\d+) pass$/m,
  fail: /^ (\d+) fail$/m,
  skip: /^ (\d+) skip$/m,
};
const ERRORS = /^ \d+ errors?$/m;
const FAILURE = '(fail) ';
const DURATION = / \[[\d.]+m?s\]$/;

function countTests(files: readonly UnitFile[], pattern: RegExp) {
  let count = 0;
  for (const { output } of files) {
    count += Number(pattern.exec(output)?.[1] ?? 0);
  }
  return count;
}

const listFailures = ({ test, output }: UnitFile) =>
  output
    .split('\n')
    .filter((line) => line.startsWith(FAILURE))
    .map((line) => `${test} › ${line.slice(FAILURE.length).replace(DURATION, '')}`);

const listUnder = (heading: string, names: readonly string[]) =>
  names.length === 0 ? [] : ['', `### ${heading}`, '', ...names.map((name) => `- ${name}`)];

export function summariseUnits(files: readonly UnitFile[], neverRun: readonly string[]) {
  const passed = countTests(files, COUNTS.pass);
  const failed = countTests(files, COUNTS.fail);
  const skipped = countTests(files, COUNTS.skip);
  const counts = [passed + failed + skipped, passed, failed, skipped, files.length];
  const stopped = files.filter(({ output }) => ERRORS.test(output) || !COUNTS.pass.test(output));
  return [
    '## Unit tests',
    '',
    '| Total | Passed | Failed | Skipped | Files |',
    '| --- | --- | --- | --- | --- |',
    `| ${counts.map(String).join(' | ')} |`,
    ...listUnder(
      'Failed',
      files.flatMap((file) => listFailures(file)),
    ),
    ...listUnder(
      'Stopped before finishing',
      stopped.map(({ test }) => test),
    ),
    ...listUnder('Didn’t run', neverRun),
    '',
  ].join('\n');
}
