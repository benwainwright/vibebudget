import type { QueryNode } from './nodes.ts';

export function requiredClauses(node: QueryNode | null): QueryNode[] {
  if (node === null) {
    return [];
  }
  return node.type === 'and' ? [...requiredClauses(node.left), ...requiredClauses(node.right)] : [node];
}
