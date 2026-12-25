import { required } from '@budget/core';

export function firstProblem(result: { success: boolean; error?: { issues: { message: string }[] } }): string | null {
  return result.success ? null : required(result.error?.issues[0]).message;
}
