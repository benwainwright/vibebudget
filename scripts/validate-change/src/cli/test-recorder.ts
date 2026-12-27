import { mkdirSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CoverageProvider, CoverageProviderModule, Vitest } from 'vitest/node';
import { readFilesRun, startRecording } from '#scripts/validate-change/src/functions-run.ts';
import {
  describeRun,
  keepPassed,
  type TestRun,
} from '#scripts/validate-change/src/run-collector.ts';
import { RUNS_FILE } from '#scripts/validate-change/src/unit-tests.ts';

const RECORDING = 'testRecording';

const recording = (): Session | null => {
  const session: unknown = Reflect.get(globalThis, RECORDING);
  return session instanceof Session ? session : null;
};

const optionsFor = (
  session: Vitest | undefined,
): ReturnType<CoverageProvider['resolveOptions']> => {
  if (!session) {
    throw new Error('Vitest hasn’t started the test recorder yet');
  }
  return {
    ...session.config.coverage,
    provider: 'custom',
    enabled: true,
    reporter: [],
    reportOnFailure: true,
  };
};

const createProvider = (): CoverageProvider => {
  const runs: TestRun[] = [];
  let session: Vitest | undefined;
  return {
    name: 'test-recorder',
    initialize: (context) => {
      session = context;
    },
    resolveOptions: () => optionsFor(session),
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
    const session = new Session();
    session.connect();
    Reflect.set(globalThis, RECORDING, session);
    await startRecording(session);
  },
  takeCoverage: async (options) => {
    const session = recording();
    const starts = options?.moduleExecutionInfo;
    return (
      session && readFilesRun(session, (url) => starts?.get(fileURLToPath(url))?.startOffset ?? 0)
    );
  },
  stopCoverage: () => recording()?.disconnect(),
  getProvider: () => createProvider(),
};

export default recorder;
