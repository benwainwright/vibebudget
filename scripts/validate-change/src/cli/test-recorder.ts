import { mkdirSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CoverageProvider, CoverageProviderModule, Vitest } from 'vitest/node';
import { readFilesRun, startRecording, type CodeStarts } from '#scripts/validate-change/src/functions-run.ts';
import { describeRun, keepPassed, type TestRun } from '#scripts/validate-change/src/run-collector.ts';
import { RUNS_FILE } from '#scripts/validate-change/src/unit-tests.ts';

const shared = globalThis as typeof globalThis & { testRecording?: Session };

const createProvider = (): CoverageProvider => {
  const runs: TestRun[] = [];
  let session: Vitest | undefined;
  return {
    name: 'test-recorder',
    initialize: (context) => {
      session = context;
    },
    resolveOptions: () =>
      ({ ...session?.config.coverage, provider: 'custom', enabled: true, reporter: [], reportOnFailure: true }) as never,
    clean: () => {},
    onAfterSuiteRun: (finished) => {
      if (session) {
        runs.push(...describeRun(session, finished));
      }
    },
    generateCoverage: () => {
      if (!session) {
        return {};
      }
      const folder = session.config.coverage.reportsDirectory;
      mkdirSync(folder, { recursive: true });
      writeFileSync(path.join(folder, RUNS_FILE), JSON.stringify(keepPassed(session, runs)));
      return {};
    },
    reportCoverage: () => {},
  };
};

const recorder: CoverageProviderModule = {
  startCoverage: async () => {
    shared.testRecording = new Session();
    shared.testRecording.connect();
    await startRecording(shared.testRecording);
  },
  takeCoverage: async (options) => {
    const starts = (options as { moduleExecutionInfo?: CodeStarts } | undefined)?.moduleExecutionInfo;
    return shared.testRecording && readFilesRun(shared.testRecording, (url) => starts?.get(fileURLToPath(url))?.startOffset ?? 0);
  },
  stopCoverage: () => shared.testRecording?.disconnect(),
  getProvider: () => createProvider(),
};

export default recorder;
