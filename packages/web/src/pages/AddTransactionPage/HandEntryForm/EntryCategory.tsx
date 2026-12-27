import { SplitParts } from '#src/components/domain/transactions/SplitParts/SplitParts.tsx';
import type { Part } from '#src/components/domain/transactions/SplitParts/parts.ts';
import { WholeCategory } from './WholeCategory.tsx';
import type { HandEntry } from './useHandEntryForm.ts';

const FEWEST_WHEN_PAIRING = 2;

interface EntryCategoryProperties {
  readonly entry: HandEntry;
}

export function EntryCategory({ entry }: EntryCategoryProperties) {
  const { setChoice, parts, setParts, partProblems, pairing } = entry;
  if (parts.length === 0) {
    return <WholeCategory entry={entry} />;
  }
  const changeParts = (next: Part[]) => {
    if (next.length === 1) {
      setChoice(next[0]?.choice ?? null);
      setParts([]);
    } else {
      setParts(next);
    }
  };
  return (
    <SplitParts
      parts={parts}
      onChange={changeParts}
      total={entry.total}
      problems={partProblems}
      fewest={pairing ? FEWEST_WHEN_PAIRING : 1}
      payee={entry.payee}
      transferAccounts={entry.transferAccounts}
    />
  );
}
