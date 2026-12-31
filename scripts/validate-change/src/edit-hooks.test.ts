import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'bun:test';
import { z } from 'zod';

const LINT = path.resolve('.claude/hooks/lint-edited-file.sh');
const REPORT = path.resolve('.claude/hooks/report-test-failures.sh');
const EDITED = 'src/edited.ts';

const block = z.object({ decision: z.literal('block'), reason: z.string() });

const environment = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));

const git = (checkout: string, ...options: string[]) =>
  execFileSync('/usr/bin/env', ['git', '-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...options], {
    cwd: checkout,
    env: environment,
    stdio: 'ignore',
  });

function writeScript(file: string, body: string) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `#!/bin/bash\n${body}\n`, { mode: 0o755 });
}

function installToolsThatExitWith(exitCode: number, checkout: string) {
  mkdirSync(path.join(checkout, 'node_modules/.cache/passed-tests'), { recursive: true });
  writeScript(path.join(checkout, 'node_modules/.bin/tsx'), `echo "$(basename "$1") in $PWD"; exit ${String(exitCode)}`);
  writeScript(path.join(checkout, 'node_modules/.bin/oxfmt'), 'exit 0');
  writeScript(path.join(checkout, 'scripts/watch-tests.sh'), `touch "${checkout}/watching"`);
}

function createRepository(checkout: string) {
  mkdirSync(path.join(checkout, 'src'), { recursive: true });
  writeFileSync(path.join(checkout, EDITED), '');
  git(checkout, 'init', '-q');
  git(checkout, 'add', EDITED);
  git(checkout, 'commit', '-q', '--no-verify', '-m', 'Start');
  installToolsThatExitWith(0, checkout);
}

function createCheckouts(folder: string) {
  const main = path.join(folder, 'main');
  const worktree = path.join(main, '.worktrees/agent');
  createRepository(main);
  git(main, 'worktree', 'add', '-q', '--detach', worktree);
  installToolsThatExitWith(0, worktree);

  const runHook = (hook: string, input: object) => {
    const output = execFileSync(hook, {
      cwd: main,
      env: { ...environment, TMPDIR: folder, CLAUDE_PROJECT_DIR: main },
      input: JSON.stringify({ hook_event_name: 'PostToolUse', ...input }),
      encoding: 'utf8',
    });
    return output === '' ? '' : block.parse(JSON.parse(output)).reason;
  };
  const edit = (file: string, session = 'one') => runHook(LINT, { session_id: session, tool_input: { file_path: file } });
  const report = (session = 'one') => runHook(REPORT, { session_id: session });

  return { folder, main, worktree, edit, report };
}

const withCheckouts = (check: (checkouts: ReturnType<typeof createCheckouts>) => void) => () => {
  const created = mkdtempSync(path.join(tmpdir(), 'edit-hooks-'));
  try {
    check(createCheckouts(realpathSync(created)));
  } finally {
    rmSync(created, { recursive: true, force: true });
  }
};

test(
  'checks a file from its own worktree, and keeps that worktree’s tests running',
  withCheckouts(({ main, worktree, edit }) => {
    installToolsThatExitWith(1, worktree);
    expect(edit(path.join(worktree, EDITED))).toContain(`check-edit.ts in ${worktree}`);
    expect(existsSync(path.join(worktree, 'watching'))).toBe(true);
    expect(existsSync(path.join(main, 'watching'))).toBe(false);
  }),
);

test(
  'checks a file in the main checkout from there, and says nothing when it is sound',
  withCheckouts(({ main, edit }) => {
    expect(edit(path.join(main, EDITED))).toBe('');
    installToolsThatExitWith(1, main);
    const reason = edit(path.join(main, EDITED));
    expect(reason).toContain(`check-edit.ts in ${main}`);
    expect(reason).not.toContain('.worktrees');
  }),
);

test(
  'finds the checkout of a file reached through a link',
  withCheckouts(({ folder, worktree, edit }) => {
    installToolsThatExitWith(1, worktree);
    symlinkSync(worktree, path.join(folder, 'link'));
    expect(edit(path.join(folder, 'link', EDITED))).toContain(path.join(worktree, EDITED));
  }),
);

test(
  'leaves other repositories, loose files and deleted files alone',
  withCheckouts(({ folder, main, edit }) => {
    const other = path.join(folder, 'other');
    createRepository(other);
    installToolsThatExitWith(1, other);
    writeFileSync(path.join(folder, 'loose.ts'), '');
    expect(edit(path.join(other, EDITED))).toBe('');
    expect(edit(path.join(folder, 'loose.ts'))).toBe('');
    expect(edit(path.join(main, 'src/gone.ts'))).toBe('');
  }),
);

test(
  'asks the agent to stop after three lint failures, but never when checks can’t run',
  withCheckouts(({ worktree, edit }) => {
    const file = path.join(worktree, EDITED);
    const editRepeatedly = () => [edit(file), edit(file), edit(file)].join('\n');
    installToolsThatExitWith(2, worktree);
    const unchecked = editRepeatedly();
    expect(unchecked).toContain('The checks could not run');
    expect(unchecked).not.toContain('STOP');
    installToolsThatExitWith(1, worktree);
    expect(editRepeatedly()).toContain('STOP');
  }),
);

test(
  'reports failures from the session’s own checkouts, and not another session’s',
  withCheckouts(({ main, worktree, edit, report }) => {
    expect(report()).not.toContain(worktree);
    edit(path.join(worktree, EDITED), 'codex-one');
    edit(path.join(worktree, EDITED), 'codex-one');
    const reported = report();
    expect(reported).toContain(`report-failures.ts in ${main}\n`);
    expect(reported.split(`report-failures.ts in ${worktree}`)).toHaveLength(2);
    expect(report('two')).not.toContain(worktree);
  }),
);

test(
  'carries on once a worktree has been removed',
  withCheckouts(({ main, worktree, edit, report }) => {
    edit(path.join(worktree, EDITED));
    rmSync(worktree, { recursive: true });
    expect(report()).toBe(`report-failures.ts in ${main}`);
  }),
);

test('runs the same scripts for Codex, which names its sessions differently', () => {
  const adapter = readFileSync('.codex/patch-hook.mjs', 'utf8');
  expect(adapter).toContain('session_id: `codex-${session}`');
  expect(adapter).toContain('lint-edited-file.sh');
});
