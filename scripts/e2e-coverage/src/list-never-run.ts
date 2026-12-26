interface Range {
  start: number;
  end: number;
  count: number;
  name?: string;
  none?: boolean;
}

export interface MeasuredFile {
  sourcePath: string;
  source?: string;
  data?: { functions?: Range[]; branches?: Range[] };
}

const LONGEST_EXCERPT = 80;

const lineAt = (source: string, position: number): number => source.slice(0, position).split('\n').length;

const excerpt = (source: string, { start, end }: Range): string =>
  source.slice(start, end).replaceAll(/\s+/g, ' ').trim().slice(0, LONGEST_EXCERPT);

const isWithin = (inner: Range, outer: Range): boolean => inner.start >= outer.start && inner.end <= outer.end;

function listInFile({ sourcePath, source = '', data = {} }: MeasuredFile): string[] {
  const { functions = [], branches = [] } = data;
  const place = ({ start }: Range) => `${sourcePath}:${String(lineAt(source, start))}`;
  const unrun = functions.filter(({ count }) => count === 0);
  const reached = branches.filter((branch) => unrun.every((whole) => !isWithin(branch, whole)));
  return [
    ...unrun.map((range) => `${place(range)} function ${range.name ?? 'without a name'}`),
    ...reached.filter(({ count }) => count === 0).map((range) => `${place(range)} branch ${excerpt(source, range)}`),
    ...reached.filter(({ count, none }) => count > 0 && none === true).map((range) => `${place(range)} always ${excerpt(source, range)}`),
  ];
}

export const listNeverRun = (files: MeasuredFile[]): string => `${files.flatMap((file) => listInFile(file)).join('\n')}\n`;
