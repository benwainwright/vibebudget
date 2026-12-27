import ts from 'typescript';
import type { MeasuredFile, Range } from './measured-file.ts';

interface SourceFunction {
  start: number;
  bodyStart: number;
  end: number;
}

const isBeforeCode = (character: string): boolean => /[\s(=]/.test(character);

function skipToCode(source: string, from: number): number {
  let position = from;
  while (isBeforeCode(source.charAt(position))) {
    position += 1;
  }
  return position;
}

const bodyOf = (node: ts.Node): ts.Node | undefined =>
  ts.isFunctionLike(node) && 'body' in node ? node.body : undefined;

function findFunctions(node: ts.Node, file: ts.SourceFile): SourceFunction[] {
  const body = bodyOf(node);
  const found = body
    ? [
        {
          start: node.getStart(file),
          bodyStart: skipToCode(file.text, body.getStart(file)),
          end: node.end,
        },
      ]
    : [];
  ts.forEachChild(node, (child) => {
    found.push(...findFunctions(child, file));
  });
  return found;
}

const isStartOf = ({ start, bodyStart }: SourceFunction, recordedStart: number): boolean =>
  recordedStart >= start && recordedStart <= bodyStart;

const AFTER_CODE = new Set([' ', '\n', ',', ')']);

const endOfCode = (source: string, end: number): number =>
  source
    .slice(0, end)
    .split('')
    .findLastIndex((character) => !AFTER_CODE.has(character));

const isRestOf = ({
  source,
  each,
  recorded,
}: {
  source: string;
  each: SourceFunction;
  recorded: Range;
}): boolean =>
  each.start >= recorded.start && endOfCode(source, each.end) === endOfCode(source, recorded.end);

export function countFunctions({ sourcePath, source = '', data }: MeasuredFile): Range[] {
  const file = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest);
  const functions = findFunctions(file, file).map((each) => ({ ...each, count: 0 }));
  const recordings = data?.functions ?? [];
  for (const recorded of recordings) {
    const recordedStart = skipToCode(source, recorded.start);
    const match =
      functions.findLast((each) => isStartOf(each, recordedStart)) ??
      functions.find((each) => isRestOf({ source, each, recorded }));
    if (match) {
      match.count += recorded.count;
    }
  }
  return functions.map(({ start, end, count }) => ({ start, end, count }));
}
