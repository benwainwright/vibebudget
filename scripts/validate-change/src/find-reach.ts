import type { FeatureArea } from './feature-areas.ts';
import { isAppEntry, isUnitTest, isTestHelper } from './file-kinds.ts';
import { findAreasNamedInPath } from './find-named-areas.ts';
import { follow } from './follow.ts';
import type { ImportersByPath } from './import-graph.ts';

export interface Reach {
  areas: FeatureArea[];
  reachesWholeApp: boolean;
}

export const findDependents = (changed: string, importers: ImportersByPath): string[] =>
  follow([changed], (file) => [...(importers.get(file) ?? [])]);

export const findNearestAreas = (changed: string, importers: ImportersByPath): Reach => {
  const reached = follow([changed], (file) => {
    const isBoundary = isAppEntry(file) || findAreasNamedInPath(file).length > 0;
    return isBoundary
      ? []
      : [...(importers.get(file) ?? [])].filter(
          (importer) => !isUnitTest(importer) && !isTestHelper(importer),
        );
  });
  const areas = new Set(
    reached.filter((file) => !isAppEntry(file)).flatMap((file) => findAreasNamedInPath(file)),
  );
  return { areas: [...areas], reachesWholeApp: reached.some((file) => isAppEntry(file)) };
};
