import { readCodebase, type CodebaseTools } from './codebase.ts';
import { prepareFingerprints } from './fingerprint.ts';
import { describePasses, splitTests, type FingerprintedCode, type PassStore, type SplitTests } from './passed-tests.ts';
import type { TestRun } from './run-collector.ts';
import type { Command } from './run-command.ts';
import { haveAllPassed, type Runner } from './run-commands.ts';
import { planUnitTests } from './unit-tests.ts';

export interface TestTools extends CodebaseTools, Runner {
  describeSurroundings: () => string;
  passes: PassStore;
  folderForRuns: string;
  takeRuns: (folder: string) => TestRun[];
  readClock: () => number;
}

export interface CheckedCode extends FingerprintedCode {
  listFiles: string[];
  tools: TestTools;
}

export const readCheckedCode = async (tools: TestTools, listFiles: string[]): Promise<CheckedCode> => {
  const codebase = await readCodebase(tools, listFiles);
  return {
    codebase,
    listFiles,
    tools,
    takeFingerprint: prepareFingerprints(codebase, tools.describeSurroundings()),
  };
};

export const splitByPasses = (tests: string[], { takeFingerprint, tools: { passes, readClock } }: CheckedCode): SplitTests =>
  splitTests(tests, { readPass: passes.read, takeFingerprint, now: readClock() });

const rememberPasses = async (code: CheckedCode) => {
  const { tools, listFiles } = code;
  const runs = tools.takeRuns(tools.folderForRuns);
  const found = describePasses({ ...code, runs, savedAt: tools.readClock() });
  if (found.length === 0) {
    return;
  }
  const codeNow = await readCheckedCode(tools, listFiles);
  for (const pass of found) {
    if (codeNow.takeFingerprint(pass) === pass.fingerprint) {
      tools.passes.save(pass);
    }
  }
};

export interface Checks {
  quickChecks: Command[];
  toRun: string[];
  limits?: string[];
}

export const haveChecksPassed = async ({ quickChecks, toRun: tests, limits }: Checks, code: CheckedCode): Promise<boolean> => {
  const { folderForRuns } = code.tools;
  const unitTests = tests.length === 0 ? [] : [planUnitTests({ tests, limits, folderForRuns })];
  const hasPassed = await haveAllPassed([...quickChecks, ...unitTests], code.tools);
  await rememberPasses(code);
  return hasPassed;
};
