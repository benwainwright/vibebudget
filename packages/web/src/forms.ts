export function firstProblem(result: { success: boolean; error?: { issues: { message: string }[] } }): string | null {
  return result.success ? null : (result.error as { issues: { message: string }[] }).issues[0]!.message;
}
