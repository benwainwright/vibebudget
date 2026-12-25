import type { FeatureArea } from './feature-areas.ts';
import { isAppEntry, isUnitTest, isTestHelper } from './file-kinds.ts';
import { findAreasNamedInPath } from './find-named-areas.ts';
import type { ImportersByPath } from './import-graph.ts';

export interface Reach {
  areas: FeatureArea[];
  reachesWholeApp: boolean;
}

const followImporters = (start: string, findNext: (file: string) => string[]) => {
  const reached = new Set<string>();
  let waiting = [start];
  while (waiting.length > 0) {
    for (const file of waiting) reached.add(file);
    waiting = waiting.flatMap((file) => findNext(file)).filter((file) => !reached.has(file));
  }
  return [...reached];
};

export const findDependents = (changed: string, importers: ImportersByPath): string[] =>
  followImporters(changed, (file) => [...(importers.get(file) ?? [])]);

export const findNearestAreas = (changed: string, importers: ImportersByPath): Reach => {
  const reached = followImporters(changed, (file) => {
    const isBoundary = isAppEntry(file) || findAreasNamedInPath(file).length > 0;
    return isBoundary ? [] : [...(importers.get(file) ?? [])].filter((importer) => !isUnitTest(importer) && !isTestHelper(importer));
  });
  const areas = new Set(reached.filter((file) => !isAppEntry(file)).flatMap((file) => findAreasNamedInPath(file)));
  return { areas: [...areas], reachesWholeApp: reached.some((file) => isAppEntry(file)) };
};
