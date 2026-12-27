import type { FeatureArea } from './feature-areas.ts';
import {
  findPackage,
  isAppCode,
  isAppWideSetting,
  isTestHelper,
  isUnitTest,
  isUnitTestBeside,
  isWholeAppTest,
} from './file-kinds.ts';
import { findDependents, findNearestAreas } from './find-reach.ts';
import { findAreasNamedInPath } from './find-named-areas.ts';
import type { ImportersByPath } from './import-graph.ts';
import { sortUnique } from './sort-unique.ts';

export interface TestableCode {
  paths: string[];
  importers: ImportersByPath;
}

export interface RelevantTests {
  unitTests: string[];
  isShared: boolean;
}

const MOST_AREAS_FOR_ONE_FEATURE = 3;
const NO_TESTS: RelevantTests = { unitTests: [], isShared: false };

const isFollowedByPackageOf = (changed: string, test: string) => {
  const owner = findPackage(changed);
  return owner === 'packages/core' || isAppWideSetting(owner) || owner === findPackage(test);
};

const findClosestTests = (changed: string, { paths, importers }: TestableCode) => {
  const importedBy = importers.get(changed) ?? new Set();
  const isImporterInSamePackage = (test: string) =>
    importedBy.has(test) && findPackage(changed) === findPackage(test);
  return paths.filter(
    (test) =>
      isUnitTest(test) && (isImporterInSamePackage(test) || isUnitTestBeside(changed, test)),
  );
};

const findWholeAppUnitTests = (changed: string, { paths }: TestableCode) =>
  paths.filter((test) => isWholeAppTest(test) && isFollowedByPackageOf(changed, test));

const findTestsOfWholeApp = (changed: string, codebase: TestableCode): RelevantTests => ({
  unitTests: [...findClosestTests(changed, codebase), ...findWholeAppUnitTests(changed, codebase)],
  isShared: true,
});

const isTestInAreas = (test: string, areas: FeatureArea[]) =>
  isUnitTest(test) && findAreasNamedInPath(test).some((area) => areas.includes(area));

const findTestsOfAreas = (
  areas: FeatureArea[],
  { changed, codebase }: { changed: string; codebase: TestableCode },
): RelevantTests => {
  const inSameAreas = codebase.paths.filter(
    (test) => isFollowedByPackageOf(changed, test) && isTestInAreas(test, areas),
  );
  const found = [...findClosestTests(changed, codebase), ...inSameAreas];
  const unitTests =
    areas.length > 0 && found.length === 0 ? findWholeAppUnitTests(changed, codebase) : found;
  return { unitTests, isShared: false };
};

const findTestsUsingHelper = (changed: string, { importers }: TestableCode): RelevantTests => ({
  ...NO_TESTS,
  unitTests: findDependents(changed, importers).filter((file) => isUnitTest(file)),
});

const findTestsForFile = (changed: string, codebase: TestableCode): RelevantTests => {
  if (isUnitTest(changed)) {
    return { ...NO_TESTS, unitTests: [changed] };
  }
  if (isAppWideSetting(changed)) {
    return findTestsOfWholeApp(changed, codebase);
  }
  if (!isAppCode(changed)) {
    return NO_TESTS;
  }
  if (isTestHelper(changed)) {
    return findTestsUsingHelper(changed, codebase);
  }
  const { areas, reachesWholeApp } = findNearestAreas(changed, codebase.importers);
  const isUsedAcrossTheApp =
    areas.length > MOST_AREAS_FOR_ONE_FEATURE || (areas.length === 0 && reachesWholeApp);
  return isUsedAcrossTheApp
    ? findTestsOfWholeApp(changed, codebase)
    : findTestsOfAreas(areas, { changed, codebase });
};

export const findRelevantTests = (changed: string[], codebase: TestableCode): RelevantTests => {
  const found = changed.map((file) => findTestsForFile(file, codebase));
  const isThere = (file: string) => codebase.paths.includes(file);
  return {
    unitTests: sortUnique(
      found.flatMap(({ unitTests }) => unitTests).filter((file) => isThere(file)),
    ),
    isShared: found.some(({ isShared }) => isShared),
  };
};
