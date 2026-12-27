import { isListOf, isRecord, isText } from './shapes.ts';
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

interface Recorder {
  post: (method: string, options?: object) => Promise<unknown>;
}

interface Recording {
  post: (method: 'Profiler.takePreciseCoverage') => Promise<{ result: ScriptCoverage[] }>;
}

export type CodeStarts = Map<string, { startOffset?: number }>;

const WRAPPERS_AROUND_A_FILE = 2;
const EXPORT_GETTER = /^\(\) => \{ try \{ return [\w$.]+ \} catch \{\} \}$/;

const isProjectFile = ({ url }: ScriptCoverage) =>
  url.startsWith('file:') && !url.includes('/node_modules/');

const findFunctionsRun = ({ functions }: ScriptCoverage, codeStart: number): CodeRange[] =>
  functions
    .slice(WRAPPERS_AROUND_A_FILE)
    .flatMap(({ ranges }) => ranges.slice(0, 1))
    .filter(({ count }) => count > 0)
    .map(({ startOffset, endOffset }) => ({
      startOffset: startOffset - codeStart,
      endOffset: endOffset - codeStart,
    }));

export const startRecording = async (profiler: Recorder): Promise<void> => {
  await profiler.post('Profiler.enable');
  await profiler.post('Profiler.startPreciseCoverage', { callCount: false, detailed: false });
};

export const readFilesRun = async (
  profiler: Recording,
  findCodeStart: (url: string) => number,
): Promise<FileRun[]> => {
  const { result } = await profiler.post('Profiler.takePreciseCoverage');
  return result
    .filter((script) => isProjectFile(script))
    .map((script) => ({
      url: script.url,
      functions: findFunctionsRun(script, findCodeStart(script.url)),
    }));
};

const isCodeRange = (value: unknown): value is CodeRange =>
  isRecord(value) &&
  typeof value['startOffset'] === 'number' &&
  typeof value['endOffset'] === 'number';

export const isFileRun = (value: unknown): value is FileRun =>
  isRecord(value) && isText(value['url']) && isListOf(value['functions'], isCodeRange);

export const hasRunOwnFunction = ({ functions }: FileRun, code: string | undefined): boolean =>
  functions.some(
    ({ startOffset, endOffset }) =>
      code === undefined || !EXPORT_GETTER.test(code.slice(startOffset, endOffset)),
  );
