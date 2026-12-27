import { SwitchField } from '#src/components/core/SwitchField.tsx';
import type { useStatementForm } from './useStatementForm.ts';

type PotMovesChoiceProperties = Readonly<Pick<ReturnType<typeof useStatementForm>, 'potMoves' | 'setPotMoves'>>;

export function PotMovesChoice({ potMoves, setPotMoves }: PotMovesChoiceProperties) {
  return (
    <SwitchField
      label="Add earlier moves to and from pots too"
      description="Moves from before the app kept pots as accounts, so the running balance follows the bank’s all the way back. They go to a closed account of their own, so your pots’ balances and your budget don’t change."
      checked={potMoves}
      onChange={setPotMoves}
    />
  );
}
