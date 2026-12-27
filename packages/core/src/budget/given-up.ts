import type { Minor } from '#src/money.ts';
import { isShortTarget, lessGivenUp } from '#src/targets.ts';
import type { BudgetCategoryLine } from '#src/types.ts';

type FundedLine = Pick<BudgetCategoryLine, 'target' | 'targetFunded' | 'targetGivenUp'>;

export function givenUpAfterTaking(
  { target, targetFunded, targetGivenUp = 0 }: FundedLine,
  taken: Minor,
): Minor {
  if (target === null) {
    return targetGivenUp;
  }
  const short = target - targetFunded;
  return targetGivenUp + Math.max(short + taken, 0) - Math.max(short, 0);
}

export const givenUpAfterAdding = (
  { targetGivenUp = 0 }: Pick<BudgetCategoryLine, 'targetGivenUp'>,
  added: Minor,
): Minor => Math.max(targetGivenUp - Math.max(added, 0), 0);

export function withGivenUp(line: BudgetCategoryLine, givenUp: Minor): BudgetCategoryLine {
  const more = givenUp - (line.targetGivenUp ?? 0);
  if (more === 0 || line.target === null || line.targetRule === null) {
    return line;
  }
  const { need, funded } = lessGivenUp({ need: line.target, funded: line.targetFunded }, more);
  return {
    ...line,
    target: need,
    targetFunded: funded,
    targetGivenUp: givenUp,
    ...(typeof line.targetLikely === 'number' && {
      targetLikely: Math.max(line.targetLikely - more, 0),
    }),
    ...(typeof line.surplus === 'number' &&
      isShortTarget(line.targetRule) && { surplus: line.surplus + more }),
  };
}
