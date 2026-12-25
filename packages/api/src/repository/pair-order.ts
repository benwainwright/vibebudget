interface InAccount {
  accountId: string;
}

export const SHOWN_PAIR_OPTIONS = 20;

export const sameAccountFirst = ({ typed, a: first, b: second }: { typed: InAccount; a: InAccount; b: InAccount }): number =>
  Number(second.accountId === typed.accountId) - Number(first.accountId === typed.accountId);
