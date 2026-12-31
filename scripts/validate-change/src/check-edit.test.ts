import { expect, test } from 'bun:test';
import { checkEdit, EDIT_HAS_LINT_ERRORS, EDIT_HAS_TYPE_ERRORS, EDIT_WAS_NOT_LINTED } from './check-edit.ts';
import type { Command } from './run-command.ts';

const check = async (file: string, failing: string[] = []) => {
  const ran: string[] = [];
  const result = await checkEdit(file, ({ name, command, options }: Command) => {
    const line = [command, ...options].join(' ');
    ran.push(line);
    const isPassed = !failing.includes(command);
    return Promise.resolve({ name, isPassed, output: isPassed ? '' : `${command} is unhappy` });
  });
  return { ...result, ran };
};

test('lints the edited file with Oxlint and typechecks every project it can break', async () => {
  const { exitCode, report, ran } = await check('packages/api/src/lock.ts');
  expect(exitCode).toBe(0);
  expect(report).toBe('');
  expect(ran).toEqual([
    'oxlint packages/api/src/lock.ts',
    'tsc --pretty -p tsconfig.json',
    'tsc --pretty -p packages/api/tsconfig.json',
    'tsc --pretty -p packages/web/tsconfig.json',
  ]);
});

test('only lints a file that types can’t depend on', async () => {
  const { ran } = await check('scripts/check-node.mjs');
  expect(ran).toEqual(['oxlint scripts/check-node.mjs']);
});

test('reports lint errors as the edit’s own problem once the types are sound', async () => {
  const { exitCode, report } = await check('packages/web/src/ui.tsx', ['oxlint']);
  expect(exitCode).toBe(EDIT_HAS_LINT_ERRORS);
  expect(report).toBe('✗ Oxlint\noxlint is unhappy');
});

test('reports lint errors alongside type errors, which may come from an unfinished change', async () => {
  const { exitCode, report } = await check('packages/web/src/ui.tsx', ['oxlint', 'tsc']);
  expect(exitCode).toBe(EDIT_HAS_TYPE_ERRORS);
  expect(report).toContain('oxlint is unhappy');
  expect(report).toContain('tsc is unhappy');
});

test.each(['Failed to parse oxlint configuration file.\n\n  x The `options.typeAware` option is only…', 'ENOENT spawn oxlint ENOENT'])(
  'doesn’t blame the edit when Oxlint can’t start: %s',
  async (output) => {
    const { exitCode, report } = await checkEdit('packages/web/src/ui.tsx', ({ name }) =>
      Promise.resolve({ name, isPassed: false, output }),
    );
    expect(exitCode).toBe(EDIT_WAS_NOT_LINTED);
    expect(report).toContain(output);
  },
);

test('reports type errors apart from lint errors', async () => {
  const { exitCode, report } = await check('packages/web/src/ui.tsx', ['tsc']);
  expect(exitCode).toBe(EDIT_HAS_TYPE_ERRORS);
  expect(report).toBe('✗ Typecheck packages/web/tsconfig.json\ntsc is unhappy');
});
