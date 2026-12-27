import { isListOf } from './shapes.ts';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasRunOwnFunction, isFileRun } from './functions-run.ts';

export interface TestRun {
  test: string;
  filesRun: string[];
  filesLoaded: string[];
  setupFiles: string[];
}

interface ModuleGraph {
  getModuleById: (id: string) => { transformResult?: { code: string } | null } | undefined;
}

interface Project {
  name: string;
  config: { root: string; setupFiles: string[]; globalSetup: string | string[] };
  vite: { environments: Record<string, { moduleGraph: ModuleGraph }> };
}

export interface TestSession {
  config: { root: string };
  projects: Project[];
  state: {
    getFiles: () => { filepath: string; result?: { state: string } }[];
    getUnhandledErrors: () => unknown[];
  };
}

export interface FinishedTest {
  testFiles: string[];
  projectName?: string;
  coverage?: unknown;
}

const findCode = ({ vite }: Project, file: string) =>
  Object.values(vite.environments)
    .map(({ moduleGraph }) => moduleGraph.getModuleById(file)?.transformResult?.code)
    .find((code) => code !== undefined);

export const describeRun = (
  { config, projects }: TestSession,
  { testFiles, projectName, coverage }: FinishedTest,
): TestRun[] => {
  const project = projects.find(({ name }) => name === projectName);
  if (!project || !isListOf(coverage, isFileRun)) {
    return [];
  }
  const relative = (file: string) => path.relative(config.root, file);
  const files = coverage.map((run) => ({ file: fileURLToPath(run.url), run }));
  const filesRun = files.filter(({ file, run }) => hasRunOwnFunction(run, findCode(project, file)));
  return testFiles.map((test) => ({
    test: relative(path.resolve(project.config.root, test)),
    filesRun: filesRun.map(({ file }) => relative(file)),
    filesLoaded: files.map(({ file }) => relative(file)),
    setupFiles: [...project.config.setupFiles, ...[project.config.globalSetup].flat()].map((file) =>
      relative(path.resolve(project.config.root, file)),
    ),
  }));
};

export const keepPassed = ({ config, state }: TestSession, runs: TestRun[]): TestRun[] => {
  if (state.getUnhandledErrors().length > 0) {
    return [];
  }
  const passed = new Set(
    state
      .getFiles()
      .filter(({ result }) => result?.state === 'pass')
      .map(({ filepath }) => path.relative(config.root, filepath)),
  );
  return runs.filter(({ test }) => passed.has(test));
};
