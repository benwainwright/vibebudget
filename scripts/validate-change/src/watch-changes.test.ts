import { expect, test } from 'bun:test';
import type { Pass } from './passed-tests.ts';
import type { Command } from './run-command.ts';
import { watchChanges, type WatchTools } from './watch-changes.ts';

const PAGE = 'packages/web/src/RulesPage.tsx';
const PAGE_TEST = 'packages/web/test/RulesPage.test.tsx';
const OWN_CODE = 'scripts/validate-change/src/watch-changes.ts';
const MINUTE = 60_000;

class Checkout {
  public readonly files = new Map([
    [PAGE, 'export const RulesPage = () => 1;'],
    [PAGE_TEST, `import { RulesPage } from '../src/RulesPage.tsx';\ntest('works', () => RulesPage());`],
    [OWN_CODE, ''],
  ]);
  public readonly changed = new Set<string>();
  public readonly added = new Set<string>();
  public readonly passes = new Map<string, Pass>();
  public readonly runs: string[][] = [];
  public readonly printed: string[] = [];
  public isCommitting = false;
  public isStillWanted = true;
  private readonly plans = new Map<number, () => void>();
  private clock = 0;
  private whenRun: (() => void) | undefined;

  public onRun(act: () => void) {
    this.whenRun = act;
  }

  public at(minutes: number, act: () => void) {
    this.plans.set(minutes * MINUTE, act);
  }

  public edit(path: string, source: string) {
    this.files.set(path, source);
    this.changed.add(path);
  }

  public async watch() {
    const ending = await watchChanges(this.makeTools());
    return { ending, minutes: Math.round(this.clock / MINUTE) };
  }

  private makeTools(): WatchTools {
    return {
      readGit: (options) => Promise.resolve(this.answerGit(options)),
      readSource: (path) => this.readSource(path),
      isThere: (path) => this.files.has(path),
      describeFile: (path) => this.files.get(path) ?? 'deleted',
      runQuietly: (command) => this.run(command),
      print: (line) => {
        this.printed.push(line);
      },
      describeSurroundings: () => 'today',
      passes: {
        read: (path) => this.passes.get(path),
        save: (pass) => this.passes.set(pass.test, pass),
      },
      folderForRuns: 'runs',
      takeRuns: () =>
        (this.runs.at(-1) ?? []).map((path) => ({
          test: path,
          filesRun: [PAGE],
          filesLoaded: [],
          setupFiles: [],
        })),
      isCommitting: () => this.isCommitting,
      isStillWanted: () => this.isStillWanted,
      wait: (milliseconds) => this.wait(milliseconds),
      readClock: () => this.clock,
    };
  }

  private answerGit(options: string[]) {
    if (options[0] === 'diff') {
      return [...this.changed].join('\0');
    }
    if (options.includes('--cached')) {
      return Array.from(this.files, ([path]) => path).join('\0');
    }
    return options.includes('--others') ? [...this.added].join('\0') : OWN_CODE;
  }

  private readSource(path: string) {
    const source = this.files.get(path) ?? '';
    if (source === 'unreadable') {
      throw new Error('cannot read it');
    }
    return source;
  }

  private run({ name, options }: Command) {
    this.runs.push(options.filter((option) => option.startsWith('packages/')));
    this.whenRun?.();
    return Promise.resolve({ name, isPassed: true, output: '' });
  }

  private wait(milliseconds: number) {
    this.clock += milliseconds;
    this.plans.get(this.clock)?.();
    return Promise.resolve();
  }
}

test('tests everything first, then each change once, and stops an hour after the last change', async () => {
  const checkout = new Checkout();
  checkout.at(10, () => {
    checkout.edit(PAGE, 'export const RulesPage = () => 2;');
  });
  await expect(checkout.watch()).resolves.toEqual({ ending: 'idle', minutes: 70 });
  expect(checkout.runs).toEqual([[PAGE_TEST], [PAGE_TEST]]);
  expect(checkout.passes.has(PAGE_TEST)).toBe(true);
  expect(checkout.printed).toContain(`Unit tests to run\n  ${PAGE_TEST}`);
});

test('runs the tests again after another edit, but not after an edit is taken back', async () => {
  const checkout = new Checkout();
  checkout.at(1, () => {
    checkout.edit(PAGE, 'export const RulesPage = () => 2;');
  });
  checkout.at(2, () => {
    checkout.edit(PAGE, 'export const RulesPage = () => 3;');
  });
  checkout.at(3, () => {
    checkout.changed.clear();
  });
  await checkout.watch();
  expect(checkout.runs).toEqual([[PAGE_TEST], [PAGE_TEST], [PAGE_TEST]]);
});

test('starts with the tests of what has changed, then the rest, skipping what passed before', async () => {
  const checkout = new Checkout();
  const other = 'packages/web/test/Other.test.tsx';
  checkout.files.set(other, 'test();');
  checkout.edit(PAGE, 'export const RulesPage = () => 2;');
  await checkout.watch();
  expect(checkout.runs).toEqual([[PAGE_TEST, other]]);

  const again = new Checkout();
  for (const [path, pass] of checkout.passes) {
    again.passes.set(path, pass);
  }
  again.files.set(other, 'test();');
  again.edit(PAGE, 'export const RulesPage = () => 2;');
  await again.watch();
  expect(again.runs).toEqual([]);
});

test('runs a new test file that git does not know yet', async () => {
  const checkout = new Checkout();
  checkout.added.add(PAGE_TEST);
  await checkout.watch();
  expect(checkout.runs).toEqual([[PAGE_TEST]]);
});

const addManyTests = (checkout: Checkout) => {
  for (let number = 0; number < 10; number += 1) {
    const path = `packages/web/test/more${String(number)}.test.tsx`;
    checkout.files.set(path, 'test();');
    checkout.added.add(path);
  }
};

test('runs many tests a few files at a time', async () => {
  const checkout = new Checkout();
  addManyTests(checkout);
  await checkout.watch();
  expect(checkout.runs.map(({ length }) => length)).toEqual([8, 3]);
});

test('starts afresh with what is left when something changes between batches', async () => {
  const checkout = new Checkout();
  addManyTests(checkout);
  checkout.onRun(() => {
    checkout.edit('README.md', 'Hello');
  });
  await checkout.watch();
  expect(checkout.runs.map(({ length }) => length)).toEqual([8, 3]);
  expect(checkout.passes.size).toBe(11);
});

test('steps aside while a commit is being made, then finishes', async () => {
  const checkout = new Checkout();
  addManyTests(checkout);
  checkout.onRun(() => {
    checkout.isCommitting = checkout.runs.length === 1;
  });
  checkout.at(5, () => {
    expect(checkout.runs).toHaveLength(1);
    checkout.isCommitting = false;
  });
  await checkout.watch();
  expect(checkout.runs.map(({ length }) => length)).toEqual([8, 3]);
});

test('says what went wrong and waits for the next change', async () => {
  const checkout = new Checkout();
  checkout.edit(PAGE, 'unreadable');
  checkout.at(5, () => {
    checkout.edit(PAGE, 'export const RulesPage = () => 2;');
  });
  await checkout.watch();
  expect(checkout.printed.filter((line) => line === 'Error: cannot read it')).toHaveLength(1);
  expect(checkout.runs).toEqual([[PAGE_TEST]]);
});

test('stops when another has taken over, or when its own code has changed', async () => {
  const replaced = new Checkout();
  replaced.at(1, () => {
    replaced.isStillWanted = false;
  });
  await expect(replaced.watch()).resolves.toEqual({ ending: 'replaced', minutes: 1 });

  const outdated = new Checkout();
  outdated.at(2, () => {
    outdated.files.set(OWN_CODE, 'better');
  });
  await expect(outdated.watch()).resolves.toEqual({ ending: 'outdated', minutes: 2 });
});
