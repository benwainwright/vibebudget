export interface CodeRange {
  startOffset: number;
  endOffset: number;
}

export interface FileRun {
  url: string;
  functions: CodeRange[];
}

interface ScriptCoverage {
  url: string;
  functions: { ranges: (CodeRange & { count: number })[] }[];
}

export interface Profiler {
  post: (method: string, options?: object) => Promise<unknown>;
}

export type CodeStarts = Map<string, { startOffset?: number }>;

const WRAPPERS_AROUND_A_FILE = 2;
const EXPORT_GETTER = /^\(\) => \{ try \{ return [\w$.]+ \} catch \{\} \}$/;

const isProjectFile = ({ url }: ScriptCoverage) => url.startsWith('file:') && !url.includes('/node_modules/');

const findFunctionsRun = ({ functions }: ScriptCoverage, codeStart: number): CodeRange[] =>
  functions
    .slice(WRAPPERS_AROUND_A_FILE)
    .flatMap(({ ranges }) => ranges.slice(0, 1))
    .filter(({ count }) => count > 0)
    .map(({ startOffset, endOffset }) => ({ startOffset: startOffset - codeStart, endOffset: endOffset - codeStart }));

export const startRecording = async (profiler: Profiler): Promise<void> => {
  await profiler.post('Profiler.enable');
  await profiler.post('Profiler.startPreciseCoverage', { callCount: false, detailed: false });
};

export const readFilesRun = async (profiler: Profiler, findCodeStart: (url: string) => number): Promise<FileRun[]> => {
  const { result } = (await profiler.post('Profiler.takePreciseCoverage')) as { result: ScriptCoverage[] };
  return result
    .filter((script) => isProjectFile(script))
    .map((script) => ({ url: script.url, functions: findFunctionsRun(script, findCodeStart(script.url)) }));
};

export const hasRunOwnFunction = ({ functions }: FileRun, code: string | undefined): boolean =>
  functions.some(({ startOffset, endOffset }) => code === undefined || !EXPORT_GETTER.test(code.slice(startOffset, endOffset)));
