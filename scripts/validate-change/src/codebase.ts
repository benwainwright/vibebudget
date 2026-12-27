import {
  findDependencies,
  findImporters,
  readModules,
  type DependenciesByPath,
  type ImportersByPath,
  type ModulesByPath,
} from './import-graph.ts';
import { splitOnNulls } from './staged-files.ts';

export interface Codebase {
  paths: string[];
  modules: ModulesByPath;
  dependencies: DependenciesByPath;
  importers: ImportersByPath;
  readSource: (path: string) => string;
}

export interface CodebaseTools {
  readGit: (options: string[]) => Promise<string>;
  readSource: (path: string) => string;
  isThere: (path: string) => boolean;
}

export const LIST_TRACKED_FILES = ['ls-files', '-z', '--', ':!e2e'];
export const LIST_ALL_FILES = [
  'ls-files',
  '-z',
  '--cached',
  '--others',
  '--exclude-standard',
  '--',
  ':!e2e',
];

const readOnce = (readSource: CodebaseTools['readSource']) => {
  const sources = new Map<string, string>();
  return (path: string) => {
    const source = sources.get(path) ?? readSource(path);
    sources.set(path, source);
    return source;
  };
};

export const readCodebase = async (
  tools: CodebaseTools,
  listFiles: string[],
): Promise<Codebase> => {
  const paths = splitOnNulls(await tools.readGit(listFiles)).filter((path) => tools.isThere(path));
  const readSource = readOnce(tools.readSource);
  const modules = readModules(paths, readSource);
  const dependencies = findDependencies({ paths, modules });
  return { paths, modules, dependencies, importers: findImporters(dependencies), readSource };
};
