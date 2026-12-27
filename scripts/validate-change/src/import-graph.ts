import { hasText } from '@budget/core';
import path from 'node:path';
import { readModule, type ImportedNames, type ModuleSummary } from './read-module.ts';

export type ModulesByPath = Map<string, ModuleSummary>;
export type DependenciesByPath = Map<string, string[]>;
export type ImportersByPath = Map<string, Set<string>>;

interface Modules {
  byPath: ModulesByPath;
  knownPaths: Set<string>;
}

interface Lookup {
  from: string;
  imported: ImportedNames;
  visited: Set<string>;
}

const WORKSPACE_PACKAGE = /^@budget\/([a-z-]+)$/;

const PACKAGE_ROOT = /^packages\/[a-z-]+\//;

const resolveSpecifier = (from: string, specifier: string) => {
  const workspacePackage = WORKSPACE_PACKAGE.exec(specifier)?.[1];
  if (hasText(workspacePackage)) {
    return `packages/${workspacePackage}/src/index.ts`;
  }
  if (specifier.startsWith('#')) {
    return `${PACKAGE_ROOT.exec(from)?.[0] ?? ''}${specifier.slice(1)}`;
  }
  return specifier.startsWith('.')
    ? path.posix.join(path.posix.dirname(from), specifier)
    : specifier;
};

const findReExported = (
  modules: Modules,
  { reExports, ...lookup }: Lookup & Pick<ModuleSummary, 'reExports'>,
): string[] => {
  const { names } = lookup.imported;
  return reExports.flatMap((reExport) => {
    if (names === 'all' || reExport.isStar) {
      return findImportedFiles(modules, { ...lookup, imported: { ...reExport, names } });
    }
    return names.some((name) => reExport.names.includes(name))
      ? findImportedFiles(modules, { ...lookup, imported: { ...reExport, names: 'all' } })
      : [];
  });
};

const canComeFrom = (summary: ModuleSummary, names: ImportedNames['names']) =>
  names === 'all' || names.some((name) => summary.ownExports.has(name));

const findImportedFiles = (modules: Modules, { from, imported, visited }: Lookup): string[] => {
  const target = resolveSpecifier(from, imported.specifier);
  if (!modules.knownPaths.has(target) || visited.has(target)) {
    return [];
  }
  const summary = modules.byPath.get(target);
  if (!summary) {
    return [target];
  }
  const isImportedDirectly = visited.size === 1;
  const own =
    summary.hasOwnCode && (isImportedDirectly || canComeFrom(summary, imported.names))
      ? [target]
      : [];
  return [
    ...own,
    ...findReExported(modules, {
      from: target,
      imported,
      visited: new Set([...visited, target]),
      reExports: summary.reExports,
    }),
  ];
};

const isScript = (file: string) => /\.tsx?$/.test(file);

export const readModules = (paths: string[], readSource: (path: string) => string): ModulesByPath =>
  new Map(
    paths
      .filter((file) => isScript(file))
      .map((file) => [file, readModule(file, readSource(file))]),
  );

type ReadImports = (summary: ModuleSummary) => ImportedNames[];

export interface ProjectFiles {
  paths: string[];
  modules: ModulesByPath;
}

export const findDependencies = (
  { paths, modules: byPath }: ProjectFiles,
  readImports: ReadImports = ({ imports }) => imports,
): DependenciesByPath => {
  const modules: Modules = { byPath, knownPaths: new Set(paths) };
  return new Map(
    Array.from(byPath, ([from, summary]) => [
      from,
      readImports(summary).flatMap((imported) =>
        findImportedFiles(modules, { from, imported, visited: new Set([from]) }),
      ),
    ]),
  );
};

export const findImporters = (dependencies: DependenciesByPath): ImportersByPath => {
  const importers: ImportersByPath = new Map();
  for (const [from, files] of dependencies) {
    for (const file of files) {
      importers.set(file, (importers.get(file) ?? new Set()).add(from));
    }
  }
  return importers;
};
