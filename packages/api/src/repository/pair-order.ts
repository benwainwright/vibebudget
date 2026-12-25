interface InAccount {
  accountId: string;
}

export const SHOWN_PAIR_OPTIONS = 20;

export const sameAccountFirst = (typed: InAccount, a: InAccount, b: InAccount): number =>
  Number(b.accountId === typed.accountId) - Number(a.accountId === typed.accountId);
