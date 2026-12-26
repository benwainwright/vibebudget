import ts from 'typescript';
import type { MeasuredFile, Range } from './measured-file.ts';

interface SourceFunction {
  start: number;
  bodyStart: number;
  end: number;
}

const isBeforeCode = (character: string | undefined): boolean => character !== undefined && /[\s(=]/.test(character);

function skipToCode(source: string, from: number): number {
  let position = from;
  while (isBeforeCode(source[position])) {
    position += 1;
  }
  return position;
}

const bodyOf = (node: ts.Node): ts.Node | undefined => (ts.isFunctionLike(node) && 'body' in node ? node.body : undefined);

function findFunctions(node: ts.Node, file: ts.SourceFile): SourceFunction[] {
  const body = bodyOf(node);
  const found = body ? [{ start: node.getStart(file), bodyStart: skipToCode(file.text, body.getStart(file)), end: node.end }] : [];
  ts.forEachChild(node, (child) => {
    found.push(...findFunctions(child, file));
  });
  return found;
}

const isStartOf = ({ start, bodyStart }: SourceFunction, recordedStart: number): boolean =>
  recordedStart >= start && recordedStart <= bodyStart;

export function countFunctions({ sourcePath, source = '', data }: MeasuredFile): Range[] {
  const file = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest);
  const functions = findFunctions(file, file);
  const counts = new Map(functions.map((each) => [each, 0]));
  const recordings = data?.functions ?? [];
  for (const recorded of recordings) {
    const recordedStart = skipToCode(source, recorded.start);
    const innermost = functions.findLast((each) => isStartOf(each, recordedStart));
    if (innermost) {
      counts.set(innermost, (counts.get(innermost) ?? 0) + recorded.count);
    }
  }
  return Array.from(counts, ([{ start, end }, count]) => ({ start, end, count }));
}
