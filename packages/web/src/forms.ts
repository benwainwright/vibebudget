/** Moves an item one place up or down, for the reorder buttons. */
export function moved<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...items];
  const [item] = next.splice(index, 1) as [T];
  next.splice(index + by, 0, item);
  return next;
}

/** The first problem the API's own schema finds in a form, so mistakes show before anything is sent. */
export function firstProblem(result: { success: boolean; error?: { issues: { message: string }[] } }): string | null {
  return result.success ? null : (result.error as { issues: { message: string }[] }).issues[0]!.message;
}
