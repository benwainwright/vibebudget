import ts from 'typescript';
import type { MeasuredFile, Range } from './measured-file.ts';

interface SourceFunction {
  start: number;
  bodyStart: number;
  end: number;
}

const bodyOf = (node: ts.Node): ts.Node | undefined => (ts.isFunctionLike(node) && 'body' in node ? node.body : undefined);

function findFunctions(node: ts.Node, file: ts.SourceFile): SourceFunction[] {
  const body = bodyOf(node);
  const found = body ? [{ start: node.getStart(file), bodyStart: body.getStart(file), end: node.end }] : [];
  ts.forEachChild(node, (child) => {
    found.push(...findFunctions(child, file));
  });
  return found;
}

const isStartOf = ({ start, bodyStart }: SourceFunction, recorded: Range): boolean => recorded.start >= start && recorded.start < bodyStart;

export function countFunctions({ sourcePath, source = '', data }: MeasuredFile): Range[] {
  const file = ts.createSourceFile(sourcePath, source, ts.ScriptTarget.Latest);
  const functions = findFunctions(file, file);
  const counts = new Map(functions.map((each) => [each, 0]));
  const recordings = data?.functions ?? [];
  for (const recorded of recordings) {
    const innermost = functions.findLast((each) => isStartOf(each, recorded));
    if (innermost) {
      counts.set(innermost, (counts.get(innermost) ?? 0) + recorded.count);
    }
  }
  return Array.from(counts, ([{ start, end }, count]) => ({ start, end, count }));
}
