import { ConfirmPanel } from '#src/components/core/ConfirmPanel/ConfirmPanel.tsx';
import { QueryInput } from '#src/components/domain/rules/QueryInput/QueryInput.tsx';
import type { QueryInputProperties } from '#src/components/domain/rules/QueryInput/types.ts';
import { formatCount } from '#src/lib/counted.ts';
import { AlsoAddRule } from './AlsoAddRule.tsx';
import { describeChanges } from './describe-changes.ts';
import type { Shown } from './useProposal.ts';
import { useSearchAndSet } from './useSearchAndSet.ts';

interface SearchAndSetProperties extends Pick<QueryInputProperties, 'value' | 'onSearch' | 'listValues'> {
  readonly shown: Shown;
}

export function SearchAndSet({ shown, ...searching }: SearchAndSetProperties) {
  const { proposal, isAsking, dismiss, isFinding, problem, startAgain, review, ...confirming } = useSearchAndSet(shown);
  return (
    <div>
      <QueryInput {...searching} onChange={startAgain} onSet={review} isFinding={isFinding} error={problem} />
      {proposal && (
        <ConfirmPanel
          open={isAsking}
          title={`Change ${formatCount(proposal.matches.length, 'transaction')}?`}
          confirmText="Change"
          also={<AlsoAddRule proposal={proposal} checked={confirming.shouldAddRule} onChange={confirming.setAddRule} />}
          onConfirm={confirming.run}
          onClose={dismiss}
        >
          {describeChanges(proposal)}
        </ConfirmPanel>
      )}
    </div>
  );
}
