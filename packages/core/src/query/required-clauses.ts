import type { QueryNode } from './nodes.ts';

export function listRequiredClauses(node: QueryNode | null): QueryNode[] {
  if (node === null) {
    return [];
  }
  return node.type === 'and' ? [...listRequiredClauses(node.left), ...listRequiredClauses(node.right)] : [node];
}
