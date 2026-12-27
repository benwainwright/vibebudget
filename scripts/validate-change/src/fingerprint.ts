import { hash } from 'node:crypto';
import type { Codebase } from './codebase.ts';
import { follow } from './follow.ts';
import { findDependencies } from './import-graph.ts';
import { sortUnique } from './sort-unique.ts';

export interface TestedCode {
  test: string;
  filesRun: string[];
}

export type TakeFingerprint = (tested: TestedCode) => string;

const SETTINGS =
  /(?:^|\/)(?:package(?:-lock)?\.json|tsconfig[^/]*\.json|vite(?:st)?\.config\.ts|\.nvmrc)$/;
const READ_BY_TESTS = /^packages\/.*\.(?!tsx?$|css$|md$|png$|svg$)[^./]+$/;
const TEST_CHOOSER = /^scripts\/validate-change\/src\/.*(?<!\.test)\.ts$/;

const RUNS_NOTHING = { codeRunOnLoad: '', importsUsedOnLoad: [] };

const digest = (text: string) => hash('sha256', text);

const canAffectEveryTest = (file: string) =>
  SETTINGS.test(file) || READ_BY_TESTS.test(file) || TEST_CHOOSER.test(file);

const remember = (describe: (file: string) => string) => {
  const described = new Map<string, string>();
  return (file: string) => {
    const description = described.get(file) ?? describe(file);
    described.set(file, description);
    return description;
  };
};

const describeEveryTestsNeeds = (
  { paths, modules, readSource }: Codebase,
  surroundings: string,
) => {
  const files = paths
    .filter((file) => canAffectEveryTest(file))
    .map((file) => `${file} ${digest(readSource(file))}`);
  const renames = paths
    .map((file) => [file, ...(modules.get(file)?.renamedReExports ?? [])])
    .filter(({ length }) => length > 1);
  return JSON.stringify([surroundings, files, renames]);
};

const describeWhatRunsOnLoad = ({ paths, modules }: Codebase) => {
  const dependencies = findDependencies(
    { paths, modules },
    ({ importsUsedOnLoad }) => importsUsedOnLoad,
  );
  return (file: string) => {
    const { codeRunOnLoad, importsUsedOnLoad } = modules.get(file) ?? RUNS_NOTHING;
    return codeRunOnLoad === ''
      ? ''
      : digest(JSON.stringify([codeRunOnLoad, importsUsedOnLoad, dependencies.get(file)]));
  };
};

export const prepareFingerprints = (codebase: Codebase, surroundings: string): TakeFingerprint => {
  const { dependencies, readSource } = codebase;
  const paths = sortUnique(codebase.paths);
  const everyTestsNeeds = digest(describeEveryTestsNeeds({ ...codebase, paths }, surroundings));
  const describeLoaded = remember(describeWhatRunsOnLoad(codebase));
  const findNext = (file: string) => dependencies.get(file) ?? [];
  const describeRun = remember((file) => {
    const imported = sortUnique(findNext(file));
    return digest(JSON.stringify([readSource(file), imported]));
  });
  return ({ test, filesRun }) => {
    const run = new Set([test, ...filesRun]);
    const loaded = new Set(follow([test], findNext));
    const described = paths
      .filter((file) => run.has(file) || loaded.has(file))
      .map((file) => [file, run.has(file) ? describeRun(file) : describeLoaded(file)])
      .filter(([, description]) => description !== '');
    return digest(JSON.stringify([everyTestsNeeds, described]));
  };
};
