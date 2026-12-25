import { WHOLE_APP_SPECS, type FeatureArea } from './feature-areas.ts';
import {
  findPackage,
  isAppCode,
  isAppWideSetting,
  isEndToEndTest,
  isTestHelper,
  isUnitTest,
  isUnitTestBeside,
  isWholeAppTest,
} from './file-kinds.ts';
import { findDependents, findNearestAreas } from './find-reach.ts';
import { findAreasNamedInPath } from './find-named-areas.ts';
import type { ImportersByPath } from './import-graph.ts';

export interface Codebase {
  paths: string[];
  importers: ImportersByPath;
}

export interface RelevantTests {
  unitTests: string[];
  specs: string[];
  isShared: boolean;
}

const MOST_AREAS_FOR_ONE_FEATURE = 3;
const MOST_SPECS_BEFORE_A_COMMIT = 6;
const NO_TESTS: RelevantTests = { unitTests: [], specs: [], isShared: false };

const isFollowedByPackageOf = (changed: string, test: string) => {
  const owner = findPackage(changed);
  return owner === 'packages/core' || isAppWideSetting(owner) || owner === findPackage(test);
};

const findClosestTests = (changed: string, { paths, importers }: Codebase) => {
  const importedBy = importers.get(changed) ?? new Set();
  const isImporterInSamePackage = (test: string) => importedBy.has(test) && findPackage(changed) === findPackage(test);
  return paths.filter((test) => isUnitTest(test) && (isImporterInSamePackage(test) || isUnitTestBeside(changed, test)));
};

const findWholeAppUnitTests = (changed: string, { paths }: Codebase) =>
  paths.filter((test) => isWholeAppTest(test) && isFollowedByPackageOf(changed, test));

const findTestsOfWholeApp = (changed: string, codebase: Codebase): RelevantTests => ({
  unitTests: [...findClosestTests(changed, codebase), ...findWholeAppUnitTests(changed, codebase)],
  specs: WHOLE_APP_SPECS,
  isShared: true,
});

const isTestInAreas = (test: string, areas: FeatureArea[]) =>
  isUnitTest(test) && findAreasNamedInPath(test).some((area) => areas.includes(area));

const findTestsOfAreas = (areas: FeatureArea[], { changed, codebase }: { changed: string; codebase: Codebase }): RelevantTests => {
  const inSameAreas = codebase.paths.filter((test) => isFollowedByPackageOf(changed, test) && isTestInAreas(test, areas));
  const found = [...findClosestTests(changed, codebase), ...inSameAreas];
  const unitTests = areas.length > 0 && found.length === 0 ? findWholeAppUnitTests(changed, codebase) : found;
  return { unitTests, specs: areas.flatMap(({ specs }) => specs), isShared: false };
};

const findTestsUsingHelper = (changed: string, { importers }: Codebase): RelevantTests => ({
  ...NO_TESTS,
  unitTests: findDependents(changed, importers).filter((file) => isUnitTest(file)),
});

const findTestsForFile = (changed: string, codebase: Codebase): RelevantTests => {
  if (isUnitTest(changed)) return { ...NO_TESTS, unitTests: [changed] };
  if (isEndToEndTest(changed)) return { ...NO_TESTS, specs: [changed] };
  if (isAppWideSetting(changed)) return findTestsOfWholeApp(changed, codebase);
  if (!isAppCode(changed)) return NO_TESTS;
  if (isTestHelper(changed)) return findTestsUsingHelper(changed, codebase);
  const { areas, reachesWholeApp } = findNearestAreas(changed, codebase.importers);
  const isUsedAcrossTheApp = areas.length > MOST_AREAS_FOR_ONE_FEATURE || (areas.length === 0 && reachesWholeApp);
  return isUsedAcrossTheApp ? findTestsOfWholeApp(changed, codebase) : findTestsOfAreas(areas, { changed, codebase });
};

const sortUnique = (files: string[]) => [...new Set(files)].toSorted((first, second) => first.localeCompare(second));

export const findRelevantTests = (changed: string[], codebase: Codebase): RelevantTests => {
  const found = changed.map((file) => findTestsForFile(file, codebase));
  const isThere = (file: string) => codebase.paths.includes(file);
  const specs = sortUnique(found.flatMap((tests) => tests.specs).filter((file) => isThere(file)));
  const hasTooManySpecs = specs.length > MOST_SPECS_BEFORE_A_COMMIT;
  return {
    unitTests: sortUnique(found.flatMap(({ unitTests }) => unitTests).filter((file) => isThere(file))),
    specs: hasTooManySpecs ? WHOLE_APP_SPECS : specs,
    isShared: hasTooManySpecs || found.some(({ isShared }) => isShared),
  };
};
